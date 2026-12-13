package com.pgmmers.radar.service.impl.model;

import com.alibaba.fastjson2.JSON;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.extension.plugins.pagination.Page;
import com.pgmmers.radar.model.query.FeatureQuery;
import com.pgmmers.radar.model.query.PageResult;
import com.pgmmers.radar.converter.FeatureMapping;
import com.pgmmers.radar.enums.FeatureType;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.mapper.FeatureMapper;
import com.pgmmers.radar.model.entity.FeaturePO;
import com.pgmmers.radar.service.cache.CacheService;
import com.pgmmers.radar.service.cache.SubscribeHandle;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.service.model.FeatureService;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.Resource;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.CollectionUtils;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

/**
 * 特征服务实现（v4.1）：ENRICH/AGGREGATE/DERIVED/RATIO 统一 CRUD + 本地缓存 + Redis pub/sub 失效。
 * 保存语义沿袭原 PreItem/Abstraction：label 同模型查重、featureName 缺省自动补 feature_&lt;id&gt;。
 */
@Service
public class FeatureServiceImpl extends BaseLocalCacheService implements FeatureService, SubscribeHandle {

    @Autowired
    private MessageSource messageSource;

    /** 管理端消息（v6.4 T3）：Locale 由 X-Lang 请求头解析（I18nConfig），缺省中文。 */
    private String msg(String key, Object... args) {
        return messageSource.getMessage(key, args, LocaleContextHolder.getLocale());
    }


    public static Logger logger = LoggerFactory.getLogger(FeatureServiceImpl.class);

    @Autowired
    private FeatureMapper featureMapper;

    @Resource
    private FeatureMapping featureMapping;

    @Autowired
    private CacheService cacheService;

    @Autowired
    private com.pgmmers.radar.service.model.FieldService fieldService;

    @Override
    public List<FeatureVO> listFeature(Long scenarioId) {
        //noinspection unchecked
        return (List<FeatureVO>) getByCache(scenarioId);
    }

    @Override
    public void onMessage(String channel, String message) {
        logger.info("feature sub:{}", message);
        try {
            // v5.1 修复：只取失效所需的 scenarioId（FeatureVO 含 JsonNode 字段，fastjson2 反序列化崩溃）
            com.alibaba.fastjson2.JSONObject obj = JSON.parseObject(message);
            if (obj != null) {
                invalidateCache(obj.getLong("scenarioId"));
            }
        } catch (Exception e) {
            logger.warn("feature sub message handle failed: {}", e.getMessage());
        }
    }

    @PostConstruct
    public void init() {
        cacheService.subscribeFeature(this);
    }

    @Override
    public Object query(Long scenarioId) {
        List<FeaturePO> list = featureMapper.selectList(
                new LambdaQueryWrapper<FeaturePO>().eq(FeaturePO::getScenarioId, scenarioId));
        if (CollectionUtils.isEmpty(list)) {
            return new ArrayList<FeatureVO>();
        }
        return featureMapping.sourceToTarget(list);
    }

    @Override
    public FeatureVO get(Long id) {
        FeaturePO feature = featureMapper.selectById(id);
        if (feature != null) {
            return featureMapping.sourceToTarget(feature);
        }
        return null;
    }

    @Override
    public CommonResult query(FeatureQuery query) {
        CommonResult result = new CommonResult();
        result.setSuccess(true);
        result.getData().put("page", queryPage(query));
        return result;
    }

    private PageResult<FeatureVO> queryPage(FeatureQuery query) {
        Page<FeaturePO> p = featureMapper.selectPage(
                new Page<>(query.getPageNo(), query.getPageSize()),
                new LambdaQueryWrapper<FeaturePO>()
                        .eq(query.getScenarioId() != null, FeaturePO::getScenarioId, query.getScenarioId())
                        .eq(!StringUtils.isEmpty(query.getType()), FeaturePO::getType, query.getType())
                        .like(!StringUtils.isEmpty(query.getLabel()), FeaturePO::getLabel, query.getLabel())
                        .eq(query.getStatus() != null, FeaturePO::getStatus, query.getStatus())
                        .orderByAsc(FeaturePO::getOrderNo)
                        .orderByAsc(FeaturePO::getId));
        List<FeatureVO> listVO = CollectionUtils.isEmpty(p.getRecords())
                ? new ArrayList<>() : featureMapping.sourceToTarget(p.getRecords());
        return new PageResult<>((int) p.getCurrent(), (int) p.getSize(), (int) p.getTotal(), listVO);
    }

    @Override
    public CommonResult save(FeatureVO feature) {
        CommonResult result = new CommonResult();
        // 同模型下 label 查重（沿袭原 PreItem/Abstraction 语义）
        Long count = featureMapper.selectCount(
                new LambdaQueryWrapper<FeaturePO>()
                        .eq(FeaturePO::getScenarioId, feature.getScenarioId())
                        .eq(FeaturePO::getLabel, feature.getLabel())
                        .ne(feature.getId() != null, FeaturePO::getId, feature.getId()));
        if (count != null && count > 0) {
            result.setMsg(msg("admin.feature.nameExists"));
            return result;
        }
        FeatureType.of(feature.getType());// 合法性预检（非法值落库后在编排层被隔离跳过）
        // v7.3：AGGREGATE 统计范围条件白名单校验（字段在字典 + 操作符在常量比较 14 枚举 +
        // IsNull/IsNotNull 无值其余必值；任一非法整体拒绝——脏配置不进引擎）
        if (FeatureType.AGGREGATE.name().equals(feature.getType())) {
            String err = validateAggregateConditions(feature);
            if (err != null) {
                result.setMsg(err);
                return result;
            }
        }
        Date sysDate = new Date();
        FeaturePO featurePO = featureMapping.targetToSource(feature);
        if (feature.getId() == null) {
            featurePO.setCreateTime(sysDate);
            featurePO.setUpdateTime(sysDate);
            featureMapper.insert(featurePO);
            feature.setId(featurePO.getId());
        } else {
            featurePO.setUpdateTime(sysDate);
            featureMapper.updateById(featurePO);
        }
        if (StringUtils.isEmpty(feature.getFeatureName())) {
            feature.setFeatureName("feature_" + feature.getId());
            FeaturePO rename = featureMapping.targetToSource(feature);
            rename.setUpdateTime(sysDate);
            featureMapper.updateById(rename);
        }
        result.getData().put("id", feature.getId());
        result.setSuccess(true);
        // 通知更新
        cacheService.publishFeature(feature);
        return result;
    }

    /** AGGREGATE 统计范围条件校验（v7.3）：返回 null=通过，否则为错误消息。 */
    private String validateAggregateConditions(FeatureVO feature) {
        com.fasterxml.jackson.databind.JsonNode conditions = feature.getDefinition() == null
                ? null : feature.getDefinition().path("conditions");
        if (conditions == null || conditions.isNull() || !conditions.isArray() || conditions.isEmpty()) {
            return null;
        }
        java.util.Set<String> columns = new java.util.HashSet<>();
        for (FieldVO field : fieldService.listField(feature.getScenarioId())) {
            columns.add(field.getFieldName());
        }
        java.util.Set<String> operators = new java.util.HashSet<>();
        for (com.pgmmers.radar.enums.ConditionOperator op : com.pgmmers.radar.enums.ConditionOperator.values()) {
            operators.add(op.name());
        }
        java.util.Set<String> noValueOps = java.util.Set.of("IsNull", "IsNotNull");
        int i = 0;
        for (com.fasterxml.jackson.databind.JsonNode node : conditions) {
            i++;
            String column = node.path("column").asText("");
            String operator = node.path("operator").asText("");
            String value = node.path("value").asText("");
            if (column.isEmpty() || !columns.contains(column)) {
                return msg("admin.feature.conditionFieldInvalid", i);
            }
            if (operator.isEmpty() || !operators.contains(operator) || operator.startsWith("Field_")) {
                return msg("admin.feature.conditionOperatorInvalid", i);
            }
            if (value.isEmpty() && !noValueOps.contains(operator)) {
                return msg("admin.feature.conditionValueRequired", i);
            }
        }
        return null;
    }

    @Override
    public CommonResult delete(Long[] id) {
        CommonResult result = new CommonResult();
        List<FeatureVO> features = new ArrayList<>();
        for (Long fid : id) {
            FeatureVO vo = get(fid);
            if (vo != null) {
                features.add(vo);
            }
        }
        int count = featureMapper.deleteBatchIds(Arrays.asList(id));
        if (count > 0) {
            result.setSuccess(true);
            for (FeatureVO vo : features) {
                cacheService.publishFeature(vo);
            }
        }
        return result;
    }

    @Override
    public CommonResult updateStatus(Long featureId, Integer status) {
        CommonResult result = new CommonResult();
        FeatureVO feature = get(featureId);
        if (feature != null) {
            feature.setStatus(status);
            FeaturePO featurePO = featureMapping.targetToSource(feature);
            featurePO.setUpdateTime(new Date());
            featureMapper.updateById(featurePO);
            result.setSuccess(true);
            cacheService.publishFeature(feature);
        }
        return result;
    }
}
