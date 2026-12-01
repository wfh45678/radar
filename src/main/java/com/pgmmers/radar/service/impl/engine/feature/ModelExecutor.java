package com.pgmmers.radar.service.impl.engine.feature;

import com.pgmmers.radar.enums.FeatureType;
import org.springframework.stereotype.Component;

/**
 * 模型评分特征执行器（v5.4，roadmap P1-5 轻量级路线）：
 * 定义 {plugin, args, sourceFields}（与 ENRICH 同构），委托模型评分插件
 * （ONNX 推理插件/远程推理服务插件均可承载），分数落 features.&lt;featureName&gt;，
 * 五类策略经 features.&lt;name&gt; 统一引用（取代已退役的 Estimator/ModelConf 两表通路）。
 * 委托骨架与失败隔离见 {@link AbstractPluginExecutor}。
 */
@Component
public class ModelExecutor extends AbstractPluginExecutor {

    @Override
    public FeatureType type() {
        return FeatureType.MODEL;
    }

    @Override
    protected String label() {
        return "model";
    }
}
