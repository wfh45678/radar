package com.pgmmers.radar.service.impl.cache;

import com.alibaba.fastjson2.JSON;
import com.pgmmers.radar.service.cache.CacheService;
import com.pgmmers.radar.service.cache.RedisService;
import com.pgmmers.radar.service.cache.SubscribeHandle;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.model.vo.model.StrategyVO;
import com.pgmmers.radar.model.vo.model.DataListRecordVO;
import com.pgmmers.radar.model.vo.model.DataListsVO;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.model.vo.model.ScenarioVO;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import com.pgmmers.radar.model.vo.model.RuleVO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

@Service
public class CacheServiceImpl implements CacheService {

    public static Logger logger = LoggerFactory.getLogger(CacheServiceImpl.class);

    public static final String prefix = "radar_";

    public static final String PUB_SUB_MODEL_CHANNEL = "radar_channel_scenario";
    public static final String PUB_SUB_FIELD_CHANNEL = "radar_channel_field";
    public static final String PUB_SUB_FEATURE_CHANNEL = "radar_channel_feature";
    public static final String PUB_SUB_RULE_CHANNEL = "radar_channel_rule";
    public static final String PUB_SUB_STRATEGY_CHANNEL = "radar_channel_strategy";
    public static final String PUB_SUB_LISTRECORD_CHANNEL = "radar_channel_listrecord";
    public static final String PUB_SUB_DATALIST_CHANNEL = "radar_channel_datalist";
    public static final String PUB_SUB_AICONFIG_CHANNEL = "radar_channel_aiconfig";
    public static final String LOGIN_CAPTCHA_PREFIX = "log_captcha_";


    @Autowired
    private RedisService redisService;

    @Override
    public void saveAntiFraudResult(String scenarioId, String sessionId, CommonResult result) {
        String key = prefix + "engine_" + scenarioId + sessionId;
        redisService.setex(key, result, 5 * 60);
    }

    @Override
    public CommonResult getAntiFraudResult(String scenarioId, String sessionId) {
        String key = prefix + "engine_" + scenarioId + sessionId;
        CommonResult result = (CommonResult) redisService.get(key);
        return result;
    }

    @Override
    public void publishModel(ScenarioVO model) {
        redisService.publish(PUB_SUB_MODEL_CHANNEL, JSON.toJSONString(model));
    }

    @Override
    public void subscribeModel(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_MODEL_CHANNEL, handler);

    }

    @Override
    public void publishField(FieldVO field) {
        redisService.publish(PUB_SUB_FIELD_CHANNEL, JSON.toJSONString(field));

    }

    @Override
    public void subscribeField(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_FIELD_CHANNEL, handler);

    }

    @Override
    public void publishFeature(FeatureVO feature) {
        redisService.publish(PUB_SUB_FEATURE_CHANNEL, JSON.toJSONString(feature));

    }

    @Override
    public void subscribeFeature(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_FEATURE_CHANNEL, handler);

    }

    @Override
    public void publishRule(RuleVO rule) {
        redisService.publish(PUB_SUB_RULE_CHANNEL, JSON.toJSONString(rule));

    }

    @Override
    public void subscribeRule(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_RULE_CHANNEL, handler);

    }

    @Override
    public void publishStrategy(StrategyVO strategy) {
        redisService.publish(PUB_SUB_STRATEGY_CHANNEL, JSON.toJSONString(strategy));

    }

    @Override
    public void subscribeStrategy(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_STRATEGY_CHANNEL, handler);

    }

    @Override
    public void publishDataListRecord(DataListRecordVO record) {
        redisService.publish(PUB_SUB_LISTRECORD_CHANNEL, JSON.toJSONString(record));

    }

    @Override
    public void subscribeDataListRecord(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_LISTRECORD_CHANNEL, handler);
    }

    @Override
    public void publishDataList(DataListsVO dataList) {
        redisService.publish(PUB_SUB_DATALIST_CHANNEL, JSON.toJSONString(dataList));

    }

    @Override
    public void subscribeDataList(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_DATALIST_CHANNEL, handler);
    }

    @Override
    public void publishAiConfig(AiConfigVO config) {
        redisService.publish(PUB_SUB_AICONFIG_CHANNEL, JSON.toJSONString(config));
    }

    @Override
    public void subscribeAiConfig(SubscribeHandle handler) {
        redisService.subscribe(PUB_SUB_AICONFIG_CHANNEL, handler);
    }

    @Override
    public void cacheCaptcha(String captcha) {
        redisService.setex(LOGIN_CAPTCHA_PREFIX + captcha, captcha, 60 * 2);
    }

    @Override
    public boolean validateCaptcha(String captcha) {
        return redisService.contains(LOGIN_CAPTCHA_PREFIX + captcha.toUpperCase());
    }

}
