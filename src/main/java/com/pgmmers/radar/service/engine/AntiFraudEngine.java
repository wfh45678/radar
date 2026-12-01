package com.pgmmers.radar.service.engine;


import com.pgmmers.radar.service.engine.vo.FeatureResult;
import com.pgmmers.radar.service.engine.vo.StrategyResult;

import java.util.Map;

/**
 * 风控引擎接口。
 * @author feihu.wang
 */
public interface AntiFraudEngine {

     /**
      * 特征执行（v4.1 特征工程）：按阶段执行 ENRICH/DERIVED（ENTRY，落库前）
      * 或 AGGREGATE/RATIO/MODEL（ANALYSIS，落库后），结果合并进 data 的 features 命名空间。
      * @param scenarioId 模型 id
      * @param data 求值上下文
      * @param stage 执行阶段
      * @return 本阶段特征结果
      */
     FeatureResult executeFeatures(Long scenarioId, Map<String, Map<String, ?>> data, com.pgmmers.radar.enums.FeatureStage stage);

     /**
      * 激活器/策略集 模型的输出点，根据风险分数输出结果，拒绝（reject）或者人工审核(review),或者通过（pass）.
      * @param scenarioId
      * @param data
      * @return
      */
     StrategyResult executeStrategy(Long scenarioId, Map<String, Map<String, ?>> data);

}
