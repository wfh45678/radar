package com.pgmmers.radar.service.engine.vo;


import com.alibaba.fastjson2.annotation.JSONField;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.pgmmers.radar.service.common.CommonResult;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class AntiFraudProcessResult extends CommonResult {

    /**
     * 特征执行结果（v4.1 特征工程：合并原 preItems+abstractions，键 features；
     * v5.4 起含 MODEL 模型评分）。
     */
    private Map<String, ?> features;

    /**
     * 策略执行结果（v4.1：响应键由 v4.0 的 activations 更名 strategies，
     * 同步修复引擎写 ES 与报表/导出读键的历史失配；调用方需按升级指南调整）。
     */
    private Map<String, ?> strategies;
    
    private Map<String, List<HitObject>> hitsDetail = new HashMap<>();
    
    private Map<String, Object> respTimes = new HashMap<>();

    /** 决策降级标记（v7.4 FAIL_OPEN）：true = 中间件故障放行兜底，strategies/features 为空 */
    private Boolean degraded;

    /** 降级错误码（如 DEGRADE_FAIL_OPEN） */
    private String errCode;

    public Boolean getDegraded() {
        return degraded;
    }

    public void setDegraded(Boolean degraded) {
        this.degraded = degraded;
    }

    public String getErrCode() {
        return errCode;
    }

    public void setErrCode(String errCode) {
        this.errCode = errCode;
    }

    public Map<String, ?> getFeatures() {
        return features;
    }

    public void setFeatures(Map<String, ?> features) {
        this.features = features;
    }

    public Map<String, ?> getStrategies() {
        return strategies;
    }

    public void setStrategies(Map<String, ?> strategies) {
        this.strategies = strategies;
    }

    public Map<String, Object> getRespTimes() {
        return respTimes;
    }

    public void setRespTimes(Map<String, Object> respTimes) {
        this.respTimes = respTimes;
    }

    public Map<String, List<HitObject>> getHitsDetail() {
        return hitsDetail;
    }

    public void setHitsDetail(Map<String, List<HitObject>> hitsDetail) {
        this.hitsDetail = hitsDetail;
    }

}
