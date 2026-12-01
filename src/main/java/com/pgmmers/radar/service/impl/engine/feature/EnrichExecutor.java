package com.pgmmers.radar.service.impl.engine.feature;

import com.pgmmers.radar.enums.FeatureType;
import org.springframework.stereotype.Component;

/**
 * 插件加工特征执行器（v4.1，原 v3.x PreItem prepare 逻辑）：
 * 委托骨架见 {@link AbstractPluginExecutor}，产出写入 features.&lt;featureName&gt;。
 */
@Component
public class EnrichExecutor extends AbstractPluginExecutor {

    @Override
    public FeatureType type() {
        return FeatureType.ENRICH;
    }

    @Override
    protected String label() {
        return "enrich";
    }
}
