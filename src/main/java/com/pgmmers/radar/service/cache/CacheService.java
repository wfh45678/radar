package com.pgmmers.radar.service.cache;


import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.model.vo.model.StrategyVO;
import com.pgmmers.radar.model.vo.model.DataListRecordVO;
import com.pgmmers.radar.model.vo.model.DataListsVO;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.model.vo.model.ScenarioVO;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import com.pgmmers.radar.model.vo.model.RuleVO;

/**
 * cache service.
 * @author feihu.wang
 */
public interface CacheService {
     void saveAntiFraudResult(String scenarioId, String sessionId, CommonResult result);

     CommonResult getAntiFraudResult(String scenarioId, String sessionId);

     void publishModel(ScenarioVO model);

     void subscribeModel(SubscribeHandle handler);

     void publishField(FieldVO field);

     void subscribeField(SubscribeHandle handler);

     void publishFeature(FeatureVO feature);

     void subscribeFeature(SubscribeHandle handler);

     void publishRule(RuleVO rule);

     void subscribeRule(SubscribeHandle handler);

     void publishStrategy(StrategyVO strategy);

     void subscribeStrategy(SubscribeHandle handler);

     void publishDataListRecord(DataListRecordVO record);
     void subscribeDataListRecord(SubscribeHandle handler);

     void publishDataList(DataListsVO dataList);
     void subscribeDataList(SubscribeHandle handler);

     /** AI 配置变更广播（v6.0 基座，多副本内存缓存失效用）。 */
     void publishAiConfig(AiConfigVO config);
     void subscribeAiConfig(SubscribeHandle handler);


     void cacheCaptcha(String captcha);

     boolean validateCaptcha(String captcha);
}
