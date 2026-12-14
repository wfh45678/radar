package com.pgmmers.radar.service.impl.label;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.pgmmers.radar.controller.engine.SyncLabelRequest;
import com.pgmmers.radar.mapper.DecisionLabelMapper;
import com.pgmmers.radar.model.entity.DecisionLabelPO;
import com.pgmmers.radar.model.entity.ScenarioPO;
import com.pgmmers.radar.mapper.ScenarioMapper;
import com.pgmmers.radar.model.vo.model.ScenarioVO;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.service.impl.model.ScenarioServiceImpl;
import com.pgmmers.radar.service.label.DecisionLabelService;
import com.pgmmers.radar.service.search.SearchEngineService;
import com.pgmmers.radar.service.search.SearchResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;

import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import co.elastic.clients.json.JsonData;

import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 决策标注服务实现（v7.4 标签回流 lite）。
 *
 * <p>快照来源：ES 决策日志（index=scenarioGuid 小写），按 {@code fields.<entryName>}=eventId
 * term 检索、{@code fields.<referenceDate>} 最新一条；strategies（含 risk 三态）/hitsDetail
 * 落 {@code DECISION_SUMMARY} JSON——效果报表基于快照内存聚合（标注为人工低频数据，量级可控），
 * ES 决策日志被保留期清理后报表仍可完整计算。</p>
 *
 * @since 7.4.0
 */
@Service
public class DecisionLabelServiceImpl implements DecisionLabelService {

    private static final Logger logger = LoggerFactory.getLogger(DecisionLabelServiceImpl.class);

    /** 效果聚合单次窗口内标注行上限（人工标注为低频数据，超出说明口径需要按时间再切分）。 */
    private static final int EFFECT_SCAN_LIMIT = 10000;

    @Autowired
    private DecisionLabelMapper labelMapper;

    @Autowired
    private ScenarioMapper scenarioMapper;

    @Autowired
    private SearchEngineService searchService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    public CommonResult saveLabel(SyncLabelRequest request) {
        CommonResult result = new CommonResult();
        ScenarioPO model = scenarioMapper.selectOne(new LambdaQueryWrapper<ScenarioPO>()
                .eq(ScenarioPO::getGuid, request.getGuid()).last("LIMIT 1"));
        if (model == null) {
            result.setMsg("场景不存在: " + request.getGuid());
            return result;
        }

        // 决策快照：ES 按 entryName 检索，取 referenceDate 最新一条（重复推送覆盖 = latest wins）
        JSONObject snapshot = fetchSnapshot(model, request.getEventId());
        if (snapshot == null) {
            result.setMsg("未找到该事件的决策记录: eventId=" + request.getEventId()
                    + "（请确认决策已发生且 ES 决策日志可检索）");
            return result;
        }

        Date now = new Date();
        DecisionLabelPO existing = labelMapper.selectOne(new LambdaQueryWrapper<DecisionLabelPO>()
                .eq(DecisionLabelPO::getScenarioGuid, request.getGuid())
                .eq(DecisionLabelPO::getEventId, request.getEventId())
                .last("LIMIT 1"));
        DecisionLabelPO po = existing == null ? new DecisionLabelPO() : existing;
        if (existing == null) {
            po.setScenarioGuid(request.getGuid());
            po.setEventId(request.getEventId());
            po.setCreateTime(now);
        }
        po.setReqId(snapshot.getString("reqId"));
        po.setLabel(request.getLabel());
        po.setNote(request.getNote());
        po.setSource(request.getSource());
        po.setLabelTime(request.getLabelTime() == null ? now : request.getLabelTime());
        po.setDecisionSummary(snapshot.toJSONString());
        po.setUpdateTime(now);
        if (existing == null) {
            labelMapper.insert(po);
        } else {
            labelMapper.updateById(po);
            logger.info("decision label overwritten (latest wins): guid={}, eventId={}, label={}",
                    request.getGuid(), request.getEventId(), request.getLabel());
        }
        result.setSuccess(true);
        result.getData().put("id", po.getId());
        result.getData().put("overwritten", existing != null);
        return result;
    }

    @Override
    public CommonResult effect(Long scenarioId, Integer windowDays) {
        CommonResult result = new CommonResult();
        ScenarioPO model = scenarioMapper.selectById(scenarioId);
        if (model == null) {
            result.setMsg("场景不存在: " + scenarioId);
            return result;
        }
        int days = windowDays == null || windowDays <= 0 ? 30 : windowDays;
        Date since = new Date(System.currentTimeMillis() - (long) days * 24 * 3600 * 1000);

        List<DecisionLabelPO> rows = labelMapper.selectList(new LambdaQueryWrapper<DecisionLabelPO>()
                .eq(DecisionLabelPO::getScenarioGuid, model.getGuid())
                .ge(DecisionLabelPO::getUpdateTime, since)
                .isNotNull(DecisionLabelPO::getDecisionSummary)
                .last("LIMIT " + EFFECT_SCAN_LIMIT));

        // 主策略名 = 快照 strategies 第一个键（与决策时执行顺序一致）
        String primaryStrategy = null;
        int labelled = rows.size();
        int fraud = 0, falsePositive = 0, inconclusive = 0, rejected = 0, reviewed = 0, passed = 0;
        // 模型级精准率/误杀率口径 = 主策略决策档 × 标签（非全局标签计数）
        int rejectedFraud = 0, rejectedFalsePositive = 0;
        Map<String, long[]> ruleStats = new LinkedHashMap<>();
        // 策略级：strategy -> [标注数, reject, review, fraudConfirm, falsePositive]
        Map<String, long[]> strategyStats = new LinkedHashMap<>();

        for (DecisionLabelPO row : rows) {
            try {
                JSONObject summary = JSON.parseObject(row.getDecisionSummary());
                if (summary == null) {
                    continue;
                }
                JSONObject strategies = summary.getJSONObject("strategies");
                if (strategies == null || strategies.isEmpty()) {
                    continue;
                }
                if (primaryStrategy == null) {
                    primaryStrategy = strategies.keySet().iterator().next();
                }
                // 规则级：hitsDetail 展开规则 key 并集
                JSONObject hitsDetail = summary.getJSONObject("hitsDetail");
                List<String> ruleKeys = new ArrayList<>();
                if (hitsDetail != null) {
                    for (String strategyKey : hitsDetail.keySet()) {
                        JSONArray hits = hitsDetail.getJSONArray(strategyKey);
                        if (hits == null) {
                            continue;
                        }
                        for (int i = 0; i < hits.size(); i++) {
                            JSONObject hit = hits.getJSONObject(i);
                            if (hit != null && hit.getString("key") != null) {
                                ruleKeys.add(hit.getString("key"));
                            }
                        }
                    }
                }
                boolean isFraud = SyncLabelRequest.FRAUD_CONFIRMED.equals(row.getLabel());
                boolean isFalsePositive = SyncLabelRequest.FALSE_POSITIVE.equals(row.getLabel());
                boolean isLabelled = isFraud || isFalsePositive;
                if (isFraud) fraud++;
                if (isFalsePositive) falsePositive++;
                if (SyncLabelRequest.INCONCLUSIVE.equals(row.getLabel())) inconclusive++;

                for (String strategyName : strategies.keySet()) {
                    JSONObject strategyResult = strategies.getJSONObject(strategyName);
                    String risk = strategyResult == null ? null : strategyResult.getString("risk");
                    long[] stat = strategyStats.computeIfAbsent(strategyName,
                            k -> new long[]{0, 0, 0, 0, 0});
                    stat[0]++;
                    if ("reject".equalsIgnoreCase(risk)) {
                        stat[1]++;
                        if (isFraud) stat[3]++;
                        if (isFalsePositive) stat[4]++;
                    } else if ("review".equalsIgnoreCase(risk)) {
                        stat[2]++;
                        if (isFraud) stat[3]++;
                        if (isFalsePositive) stat[4]++;
                    }
                    // 模型级口径：主策略 risk 作为该笔决策结果
                    if (strategyName.equals(primaryStrategy)) {
                        if ("reject".equalsIgnoreCase(risk)) {
                            rejected++;
                            if (isFraud) rejectedFraud++;
                            if (isFalsePositive) rejectedFalsePositive++;
                        }
                        else if ("review".equalsIgnoreCase(risk)) reviewed++;
                        else passed++;
                    }
                }
                for (String ruleKey : ruleKeys) {
                    long[] stat = ruleStats.computeIfAbsent(ruleKey, k -> new long[]{0, 0, 0});
                    stat[0]++;
                    if (isFraud) stat[1]++;
                    if (isFalsePositive) stat[2]++;
                    // isLabelled 的行已含于 stat[0]
                }
            } catch (Exception e) {
                logger.warn("label summary parse skipped: id={}, {}", row.getId(), e.getMessage());
            }
        }

        // 标注覆盖率分母：窗口内全部决策数（ES count，标注为人工抽样时覆盖率必然远小于 1）
        long totalDecisions = countDecisions(model, since);

        Map<String, Object> modelLevel = new LinkedHashMap<>();
        modelLevel.put("labelled", labelled);
        modelLevel.put("fraudConfirmed", fraud);
        modelLevel.put("falsePositive", falsePositive);
        modelLevel.put("inconclusive", inconclusive);
        modelLevel.put("rejected", rejected);
        modelLevel.put("reviewed", reviewed);
        modelLevel.put("passed", passed);
        modelLevel.put("precision", ratio(rejected == 0 ? 0L : rejectedFraud, rejected));
        modelLevel.put("falsePositiveRate", ratio(rejected == 0 ? 0L : rejectedFalsePositive, rejected));
        modelLevel.put("coverage", ratio(labelled, (int) totalDecisions));
        modelLevel.put("totalDecisions", totalDecisions);
        modelLevel.put("primaryStrategy", primaryStrategy);

        List<Map<String, Object>> strategyList = new ArrayList<>();
        for (Map.Entry<String, long[]> entry : strategyStats.entrySet()) {
            long[] s = entry.getValue();
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("strategy", entry.getKey());
            item.put("labelled", s[0]);
            item.put("rejected", s[1]);
            item.put("reviewed", s[2]);
            item.put("rejectPrecision", ratio(s[1] == 0 ? 0L : s[3], s[1]));
            item.put("rejectFalsePositiveRate", ratio(s[1] == 0 ? 0L : s[4], s[1]));
            item.put("reviewPrecision", ratio(s[2] == 0 ? 0L : s[3], s[2]));
            item.put("reviewFalsePositiveRate", ratio(s[2] == 0 ? 0L : s[4], s[2]));
            strategyList.add(item);
        }

        List<Map<String, Object>> ruleList = new ArrayList<>();
        for (Map.Entry<String, long[]> entry : ruleStats.entrySet()) {
            long[] s = entry.getValue();
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("rule", entry.getKey());
            item.put("labelledHits", s[0]);
            item.put("precision", ratio(s[0] == 0 ? 0 : s[1], s[0]));
            item.put("falsePositiveRate", ratio(s[0] == 0 ? 0 : s[2], s[0]));
            ruleList.add(item);
        }

        result.getData().put("windowDays", days);
        result.getData().put("model", modelLevel);
        result.getData().put("strategies", strategyList);
        result.getData().put("rules", ruleList);
        result.setSuccess(true);
        return result;
    }

    @Override
    public Map<String, long[]> ruleLabelStats(Long scenarioId, int windowDays) {
        ScenarioPO model = scenarioMapper.selectById(scenarioId);
        Map<String, long[]> ruleStats = new LinkedHashMap<>();
        if (model == null) {
            return ruleStats;
        }
        Date since = new Date(System.currentTimeMillis() - (long) windowDays * 24 * 3600 * 1000);
        List<DecisionLabelPO> rows = labelMapper.selectList(new LambdaQueryWrapper<DecisionLabelPO>()
                .eq(DecisionLabelPO::getScenarioGuid, model.getGuid())
                .ge(DecisionLabelPO::getUpdateTime, since)
                .isNotNull(DecisionLabelPO::getDecisionSummary)
                .last("LIMIT " + EFFECT_SCAN_LIMIT));
        for (DecisionLabelPO row : rows) {
            try {
                JSONObject summary = JSON.parseObject(row.getDecisionSummary());
                JSONObject hitsDetail = summary == null ? null : summary.getJSONObject("hitsDetail");
                if (hitsDetail == null) {
                    continue;
                }
                boolean isFraud = SyncLabelRequest.FRAUD_CONFIRMED.equals(row.getLabel());
                boolean isFalsePositive = SyncLabelRequest.FALSE_POSITIVE.equals(row.getLabel());
                for (String strategyKey : hitsDetail.keySet()) {
                    JSONArray hits = hitsDetail.getJSONArray(strategyKey);
                    if (hits == null) {
                        continue;
                    }
                    for (int i = 0; i < hits.size(); i++) {
                        JSONObject hit = hits.getJSONObject(i);
                        String key = hit == null ? null : hit.getString("key");
                        if (key == null) {
                            continue;
                        }
                        long[] stat = ruleStats.computeIfAbsent(key, k -> new long[]{0, 0, 0});
                        stat[0]++;
                        if (isFraud) stat[1]++;
                        if (isFalsePositive) stat[2]++;
                    }
                }
            } catch (Exception e) {
                logger.warn("rule label stats parse skipped: id={}, {}", row.getId(), e.getMessage());
            }
        }
        return ruleStats;
    }

    @Override
    public CommonResult search(Long scenarioId, String label, int page, int size) {
        CommonResult result = new CommonResult();
        ScenarioPO model = scenarioMapper.selectById(scenarioId);
        if (model == null) {
            result.setMsg("场景不存在: " + scenarioId);
            return result;
        }
        int safeSize = Math.min(Math.max(size, 1), 200);
        int safePage = Math.max(page, 1);
        LambdaQueryWrapper<DecisionLabelPO> wrapper = new LambdaQueryWrapper<DecisionLabelPO>()
                .eq(DecisionLabelPO::getScenarioGuid, model.getGuid())
                .orderByDesc(DecisionLabelPO::getUpdateTime);
        if (label != null && !label.isBlank()) {
            wrapper.eq(DecisionLabelPO::getLabel, label);
        }
        long total = labelMapper.selectCount(wrapper);
        List<DecisionLabelPO> rows = labelMapper.selectList(wrapper
                .last("LIMIT " + safeSize + " OFFSET " + (long) (safePage - 1) * safeSize));
        List<Map<String, Object>> items = new ArrayList<>();
        for (DecisionLabelPO row : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.getId());
            item.put("eventId", row.getEventId());
            item.put("reqId", row.getReqId());
            item.put("label", row.getLabel());
            item.put("note", row.getNote());
            item.put("source", row.getSource());
            item.put("labelTime", row.getLabelTime());
            item.put("updateTime", row.getUpdateTime());
            items.add(item);
        }
        result.getData().put("total", total);
        result.getData().put("rows", items);
        result.getData().put("page", safePage);
        result.getData().put("size", safeSize);
        result.setSuccess(true);
        return result;
    }

    // ===== 内部 =====

    /**
     * ES 决策快照检索：fields.<entryName> = eventId，取 fields.<referenceDate> 最新一条。
     * 返回结构：{reqId, referenceDate, strategies, hitsDetail}；查不到返回 null。
     */
    private JSONObject fetchSnapshot(ScenarioPO model, String eventId) {
        try {
            Query term = Query.of(q -> q.term(t -> t.field("fields." + model.getEntryName())
                    .value(v -> v.stringValue(eventId))));
            SearchResult result = searchService.search(model.getGuid().toLowerCase(), term, null, 0, 10);
            if (result.getTotal() <= 0) {
                return null;
            }
            JSONObject best = null;
            long bestTs = Long.MIN_VALUE;
            for (String source : result.getSources()) {
                JSONObject doc = JSON.parseObject(source);
                JSONObject fields = doc.getJSONObject("fields");
                if (fields == null) {
                    continue;
                }
                Object ts = fields.get(model.getReferenceDate());
                long tsValue = ts instanceof Number ? ((Number) ts).longValue() : 0L;
                if (best == null || tsValue >= bestTs) {
                    best = doc;
                    bestTs = tsValue;
                }
            }
            if (best == null) {
                return null;
            }
            JSONObject snapshot = new JSONObject();
            snapshot.put("reqId", best.getString("_id"));
            JSONObject fields = best.getJSONObject("fields");
            snapshot.put("referenceDate", fields == null ? null : fields.get(model.getReferenceDate()));
            snapshot.put("strategies", best.getJSONObject("strategies"));
            snapshot.put("hitsDetail", best.getJSONObject("hitsDetail"));
            return snapshot;
        } catch (Exception e) {
            logger.warn("decision snapshot fetch failed: guid={}, eventId={}, {}",
                    model.getGuid(), eventId, e.getMessage());
            return null;
        }
    }

    /** 窗口内全部决策数（ES count，range referenceDate >= since；失败返回 -1 并由前端提示覆盖率未知）。 */
    private long countDecisions(ScenarioPO model, Date since) {
        try {
            Query range = Query.of(q -> q.range(r -> r.untyped(u -> u
                    .field("fields." + model.getReferenceDate())
                    .gte(JsonData.of(since.getTime())))));
            SearchResult result = searchService.search(model.getGuid().toLowerCase(), range, null, 0, 0);
            return result.getTotal();
        } catch (Exception e) {
            logger.warn("decision count failed: guid={}, {}", model.getGuid(), e.getMessage());
            return -1;
        }
    }

    private double ratio(long numerator, long denominator) {
        if (denominator <= 0 || numerator < 0) {
            return -1; // -1 = 分母为 0/分母未知，前端展示为「-」
        }
        return Math.round(10000.0 * numerator / denominator) / 100.0;
    }
}
