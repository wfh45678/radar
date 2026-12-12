package com.pgmmers.radar.service.impl.engine.backtest;

import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import co.elastic.clients.json.JsonData;
import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.pgmmers.radar.enums.StatusType;
import com.pgmmers.radar.enums.StrategyType;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.model.vo.model.ScenarioVO;
import com.pgmmers.radar.model.vo.model.StrategyVO;
import com.pgmmers.radar.service.engine.backtest.BacktestService;
import com.pgmmers.radar.service.engine.strategy.StrategyExecutor;
import com.pgmmers.radar.service.engine.strategy.StrategyOutcome;
import com.pgmmers.radar.service.engine.vo.HitObject;
import com.pgmmers.radar.service.impl.engine.strategy.StrategyExecutorRegistry;
import com.pgmmers.radar.service.model.DataListsService;
import com.pgmmers.radar.service.model.FieldService;
import com.pgmmers.radar.service.model.ScenarioService;
import com.pgmmers.radar.service.model.StrategyService;
import com.pgmmers.radar.service.search.SearchEngineService;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * 策略回测实现（v7.1）：配置一次性装载 + search_after 流式取事件 + 五类策略执行器逐事件重放，
 * 全程只读旁路（不碰 Mongo/Redis/ES 写路径与 MySQL 写路径，不执行任何插件外呼）。
 *
 * <p>对照同源：生产决策分布与规则命中直接读事件文档 strategies/hitsDetail 段，不重算生产；
 * 沙箱决策来自副本配置重放。逐规则对比 join 键=策略名+规则 label（HitObject.desc 即规则 label）。</p>
 *
 * @since 7.1.0
 */
@Service
public class BacktestServiceImpl implements BacktestService {

    private static final Logger logger = LoggerFactory.getLogger(BacktestServiceImpl.class);

    /** 单次回放默认上限与硬上限（防误选全量窗口）。 */
    private static final int DEFAULT_LIMIT = 10_000;
    private static final int HARD_LIMIT = 50_000;
    /** search_after 单页条数。 */
    private static final int PAGE_SIZE = 1_000;

    @Autowired
    private ScenarioService scenarioService;

    @Autowired
    private StrategyService strategyService;

    @Autowired
    private DataListsService dataListsService;

    @Autowired
    private FieldService fieldService;

    @Autowired
    private StrategyExecutorRegistry executorRegistry;

    @Autowired
    private SearchEngineService searchService;

    @Override
    public BacktestReport backtest(BacktestRequest request) {
        long beginMs = System.currentTimeMillis();
        validate(request);
        ScenarioVO source = scenarioService.getScenarioById(request.sourceScenarioId());
        if (source == null) {
            throw new IllegalArgumentException("事件源场景不存在: " + request.sourceScenarioId());
        }
        ScenarioVO target = scenarioService.getScenarioById(request.targetScenarioId());
        if (target == null) {
            throw new IllegalArgumentException("配置源场景不存在: " + request.targetScenarioId());
        }

        String index = source.getGuid().toLowerCase();
        try {
            if (!searchService.indexExist(index)) {
                throw new IllegalArgumentException("事件源场景索引不存在（未 build 或无事件数据）: " + source.getLabel());
            }
        } catch (IOException e) {
            throw new IllegalStateException("ES 索引探测失败: " + e.getMessage(), e);
        }

        List<Note> notes = new ArrayList<>();
        if (request.sourceScenarioId().equals(request.targetScenarioId())) {
            notes.add(new Note("selfCompare", List.of()));
        }
        if (target.getStatus() != null && target.getStatus() == StatusType.ACTIVE.getKey()) {
            notes.add(new Note("targetActive", List.of()));
        }
        compareFieldDictionary(source, target, notes);

        // 配置一次性装载（规则/名单经各自 Caffeine 缓存，循环内零 DB）
        List<StrategyVO> strategies = strategyService.listStrategy(target.getId()).stream()
                .filter(s -> s.getStatus() != null && s.getStatus().equals(StatusType.ACTIVE.getKey()))
                .toList();
        if (strategies.isEmpty()) {
            notes.add(new Note("noActiveStrategies", List.of()));
        }
        Map<String, Object> lists = dataListsService.getDataListMap(target.getId());

        // 事件流（时间窗锚点=事件源场景 referenceDate）
        String rangeField = "fields." + source.getReferenceDate();
        Query windowQuery = Query.of(q -> q.range(r -> r.untyped(u -> u
                .field(rangeField)
                .gte(JsonData.of(request.beginTime()))
                .lte(JsonData.of(request.endTime())))));
        long total;
        try {
            total = searchService.count(index, windowQuery, null);
        } catch (IOException e) {
            throw new IllegalStateException("窗口计数失败: " + e.getMessage(), e);
        }
        int limit = clamp(request.limit());

        // 累计器：策略名 → [pass, review, reject]；(策略名\u0000规则label) → 命中数
        Map<String, long[]> sandDist = new TreeMap<>();
        Map<String, long[]> prodDist = new TreeMap<>();
        Map<String, Long> sandRuleHits = new HashMap<>();
        Map<String, Long> prodRuleHits = new HashMap<>();
        Set<String> prodStrategySeen = new LinkedHashSet<>();
        long strategyErrors = 0;

        long sampled = 0;
        List<Long> after = null;
        while (sampled < limit) {
            SearchEngineService.SearchAfterPage page;
            try {
                page = searchService.searchAfter(index, windowQuery, after,
                        (int) Math.min(PAGE_SIZE, limit - sampled));
            } catch (IOException e) {
                throw new IllegalStateException("事件读取失败（已回放 " + sampled + " 条）: " + e.getMessage(), e);
            }
            for (String src : page.sources()) {
                if (sampled >= limit) {
                    break;
                }
                if (src == null) {
                    continue;
                }
                sampled++;
                JSONObject doc = JSON.parseObject(src);
                JSONObject fields = doc.getJSONObject("fields");
                JSONObject features = doc.getJSONObject("features");
                Map<String, Map<String, ?>> data = new HashMap<>();
                data.put("fields", fields == null ? new HashMap<String, Object>() : fields);
                data.put("features", features == null ? new HashMap<String, Object>() : features);

                accumulateProd(doc, prodDist, prodRuleHits, prodStrategySeen);
                for (StrategyVO strategy : strategies) {
                    StrategyType type = StrategyType.of(strategy.getType());
                    StrategyExecutor executor = type == null ? null : executorRegistry.get(type);
                    if (executor == null) {
                        continue;
                    }
                    try {
                        StrategyOutcome outcome = executor.execute(strategy, data, lists);
                        bump(sandDist, strategy.getStrategyName(), outcome.getRisk());
                        for (Map.Entry<String, HitObject> hit : outcome.getHits2().entrySet()) {
                            if (hit.getKey().startsWith("rule_")) {
                                String label = labelOf(hit.getValue(), hit.getKey());
                                sandRuleHits.merge(strategy.getStrategyName() + "\u0000" + label, 1L, Long::sum);
                            }
                        }
                    } catch (Exception e) {
                        // 单策略单事件异常隔离（与引擎编排同语义）：跳过该次，不影响整体
                        strategyErrors++;
                        logger.debug("backtest strategy error, strategy={}, reqId-less event #{}: {}",
                                strategy.getStrategyName(), sampled, e.getMessage());
                    }
                }
            }
            after = page.nextAfter();
            if (after == null) {
                break;
            }
        }
        boolean truncated = total > sampled;
        if (truncated) {
            notes.add(new Note("truncated", List.of(String.valueOf(sampled), String.valueOf(total))));
        }
        if (strategyErrors > 0) {
            notes.add(new Note("strategyErrors", List.of(String.valueOf(strategyErrors))));
        }

        // 未回放的生产策略（文档中出现但沙箱无同名策略——副本中删除/改名）
        Set<String> sandNames = new LinkedHashSet<>();
        for (StrategyVO strategy : strategies) {
            sandNames.add(strategy.getStrategyName());
        }
        List<String> notReplayed = prodStrategySeen.stream().filter(n -> !sandNames.contains(n)).toList();
        if (!notReplayed.isEmpty()) {
            notes.add(new Note("prodStrategyNotReplayed", List.of(String.join("、", notReplayed))));
        }

        List<StrategyCompare> compares = new ArrayList<>();
        for (StrategyVO strategy : strategies) {
            String name = strategy.getStrategyName();
            long[] prod = prodDist.getOrDefault(name, new long[3]);
            long[] sand = sandDist.getOrDefault(name, new long[3]);
            compares.add(new StrategyCompare(name, prodStrategySeen.contains(name),
                    new Dist(prod[0], prod[1], prod[2]), new Dist(sand[0], sand[1], sand[2]),
                    compareRules(name, prodRuleHits, sandRuleHits)));
        }

        long elapsed = System.currentTimeMillis() - beginMs;
        logger.info("backtest done, source={}, target={}, total={}, sampled={}, strategies={}, elapsed={}ms",
                source.getId(), target.getId(), total, sampled, compares.size(), elapsed);
        return new BacktestReport(source.getId(), target.getId(),
                request.beginTime(), request.endTime(), total, sampled, truncated, elapsed, compares, notes);
    }

    // ===== 校验与字段字典 =====

    private void validate(BacktestRequest request) {
        if (request == null || request.sourceScenarioId() == null || request.targetScenarioId() == null) {
            throw new IllegalArgumentException("请指定事件源与配置源场景");
        }
        if (request.beginTime() == null || request.endTime() == null || request.beginTime() >= request.endTime()) {
            throw new IllegalArgumentException("时间窗非法（开始时间需早于结束时间）");
        }
    }

    /** 字段字典差异 → notes（沙箱条件引用字段在事件源缺失/类型漂移，重放按缺失处理）。 */
    private void compareFieldDictionary(ScenarioVO source, ScenarioVO target, List<Note> notes) {
        Map<String, String> sourceFields = new LinkedHashMap<>();
        for (FieldVO field : fieldService.listField(source.getId())) {
            sourceFields.put(field.getFieldName(), field.getFieldType());
        }
        List<String> missing = new ArrayList<>();
        List<String> typeChanged = new ArrayList<>();
        for (FieldVO field : fieldService.listField(target.getId())) {
            String sourceType = sourceFields.get(field.getFieldName());
            if (sourceType == null) {
                missing.add(field.getFieldName());
            } else if (!sourceType.equals(field.getFieldType())) {
                typeChanged.add(field.getFieldName() + "(" + sourceType + "→" + field.getFieldType() + ")");
            }
        }
        if (!missing.isEmpty()) {
            notes.add(new Note("fieldMissingInSource", List.of(String.join("、", missing))));
        }
        if (!typeChanged.isEmpty()) {
            notes.add(new Note("fieldTypeChanged", List.of(String.join("、", typeChanged))));
        }
    }

    // ===== 累计与汇总 =====

    /** 生产对照累计：决策分布读 strategies.<name>.risk；规则命中读 hitsDetail.<name>.rule_<id>（desc 即 label）。 */
    private void accumulateProd(JSONObject doc, Map<String, long[]> prodDist,
                                Map<String, Long> prodRuleHits, Set<String> prodStrategySeen) {
        JSONObject prodStrategies = doc.getJSONObject("strategies");
        if (prodStrategies == null) {
            return;
        }
        JSONObject hitsDetail = doc.getJSONObject("hitsDetail");
        for (String name : prodStrategies.keySet()) {
            prodStrategySeen.add(name);
            JSONObject risk = prodStrategies.getJSONObject(name);
            if (risk != null) {
                bump(prodDist, name, risk.getString("risk"));
            }
            JSONObject detail = hitsDetail == null ? null : hitsDetail.getJSONObject(name);
            if (detail != null) {
                for (String key : detail.keySet()) {
                    if (!key.startsWith("rule_")) {
                        continue;
                    }
                    JSONObject hit = detail.getJSONObject(key);
                    String label = labelOf(hit, key);
                    prodRuleHits.merge(name + "\u0000" + label, 1L, Long::sum);
                }
            }
        }
    }

    /** 逐规则对比：join 键=规则 label（同策略内）；对侧缺失侧为 null。 */
    private List<RuleCompare> compareRules(String strategyName,
                                           Map<String, Long> prodRuleHits, Map<String, Long> sandRuleHits) {
        Map<String, Long[]> merged = new TreeMap<>();
        for (Map.Entry<String, Long> entry : prodRuleHits.entrySet()) {
            String[] parts = splitKey(entry.getKey());
            if (parts[0].equals(strategyName)) {
                merged.computeIfAbsent(parts[1], k -> new Long[]{null, null})[0] = entry.getValue();
            }
        }
        for (Map.Entry<String, Long> entry : sandRuleHits.entrySet()) {
            String[] parts = splitKey(entry.getKey());
            if (parts[0].equals(strategyName)) {
                merged.computeIfAbsent(parts[1], k -> new Long[]{null, null})[1] = entry.getValue();
            }
        }
        List<RuleCompare> rules = new ArrayList<>();
        for (Map.Entry<String, Long[]> entry : merged.entrySet()) {
            Long prod = entry.getValue()[0];
            Long sand = entry.getValue()[1];
            rules.add(new RuleCompare(strategyName, entry.getKey(), prod, sand, prod != null && sand != null));
        }
        return rules;
    }

    private static String[] splitKey(String key) {
        int idx = key.indexOf('\u0000');
        return new String[]{key.substring(0, idx), key.substring(idx + 1)};
    }

    private static void bump(Map<String, long[]> dist, String strategy, String risk) {
        long[] counts = dist.computeIfAbsent(strategy, k -> new long[3]);
        switch (risk == null ? "" : risk) {
            case "pass" -> counts[0]++;
            case "review" -> counts[1]++;
            case "reject" -> counts[2]++;
            default -> {
                // 非标准决策值（历史脏数据）不计数
            }
        }
    }

    /** 规则 label：优先命中明细 desc（规则 label），缺失回退命中键原文。 */
    private static String labelOf(Object hitWithDesc, String key) {
        if (hitWithDesc instanceof HitObject hitObject && hitObject.getDesc() != null
                && !hitObject.getDesc().isEmpty()) {
            return hitObject.getDesc();
        }
        if (hitWithDesc instanceof JSONObject json && json.getString("desc") != null
                && !json.getString("desc").isEmpty()) {
            return json.getString("desc");
        }
        return key;
    }

    private static int clamp(Integer limit) {
        if (limit == null || limit <= 0) {
            return DEFAULT_LIMIT;
        }
        return Math.min(limit, HARD_LIMIT);
    }
}
