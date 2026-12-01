package com.pgmmers.radar.test;

import com.pgmmers.radar.config.EngineMetrics;
import com.pgmmers.radar.enums.FeatureType;
import com.pgmmers.radar.model.vo.model.FeatureVO;
import com.pgmmers.radar.service.engine.feature.FeatureIsolationException;
import com.pgmmers.radar.service.engine.feature.FeatureOutcome;
import com.pgmmers.radar.service.impl.engine.feature.EnrichExecutor;
import com.pgmmers.radar.service.impl.engine.feature.FeatureExecutorRegistry;
import com.pgmmers.radar.service.impl.engine.feature.ModelExecutor;
import com.pgmmers.radar.service.impl.engine.plugin.PluginEntry;
import com.pgmmers.radar.service.impl.engine.plugin.PluginManager;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/**
 * L1 纯单测（v5.4）：MODEL 模型评分特征执行器委托链——评分产出落 features /
 * 插件缺失隔离（unknown 标签防基数爆炸）/ 插件异常隔离（错误标记）/
 * strict 模式事件失败 / 注册表按 type 分发。
 * 仿 PluginIsolationTest 模式，不依赖容器与真实插件，PluginEntry 执行器用 lambda 注入。
 */
public class ModelExecutorTest {

    private ModelExecutor modelExecutor;
    private SimpleMeterRegistry registry;

    @BeforeEach
    public void setUp() {
        registry = new SimpleMeterRegistry();
        PluginManager pluginManager = new PluginManager();
        pluginManager.register(new PluginEntry("SCORE", "SCORE", "模型评分插件", "NUMBER", false,
                PluginEntry.Source.BUILTIN_V3, List.of(), List.of(),
                (feature, jsonInfo, sf) -> 0.87));
        pluginManager.register(new PluginEntry("BOOM", "BOOM", "抛异常插件", "NUMBER", false,
                PluginEntry.Source.BUILTIN_V3, List.of(), List.of(),
                (feature, jsonInfo, sf) -> { throw new IllegalStateException("model down"); }));
        modelExecutor = new ModelExecutor();
        ReflectionTestUtils.setField(modelExecutor, "pluginManager", pluginManager);
        ReflectionTestUtils.setField(modelExecutor, "engineMetrics", new EngineMetrics(registry));
    }

    private FeatureVO feature(String plugin) {
        FeatureVO feature = new FeatureVO();
        feature.setStatus(1);
        feature.setType(FeatureType.MODEL.name());
        feature.setFeatureName("model_score");
        feature.setScenarioId(1L);
        com.fasterxml.jackson.databind.node.ObjectNode definition =
                com.fasterxml.jackson.databind.node.JsonNodeFactory.instance.objectNode();
        definition.put("plugin", plugin);
        definition.putArray("sourceFields").add("features.tran_amt_1_day_sum");
        feature.setDefinition(definition);
        return feature;
    }

    @Test
    @DisplayName("MODEL 委托插件成功：评分落 features（编排层写入 features.<featureName>）")
    public void delegatesToPluginAndProducesScore() {
        ReflectionTestUtils.setField(modelExecutor, "isolation", "isolated");
        Map<String, Map<String, ?>> data = new HashMap<>();
        data.put("features", new HashMap<String, Object>());
        FeatureOutcome outcome = modelExecutor.execute(feature("SCORE"), data, Map.of());
        Assertions.assertTrue(outcome.isPresent());
        Assertions.assertEquals(0.87, outcome.getValue());
        Assertions.assertEquals(1.0, registry.get("radar_plugin_executions_total")
                .tag("plugin", "SCORE").tag("result", "success").counter().count());
    }

    @Test
    @DisplayName("评分插件缺失：isolated 模式错误标记，计数归并 unknown 标签")
    public void missingPluginIsolated() {
        ReflectionTestUtils.setField(modelExecutor, "isolation", "isolated");
        FeatureOutcome outcome = modelExecutor.execute(feature("NO_SUCH_MODEL_XYZ"), Map.of(), Map.of());
        Assertions.assertTrue(((Map<?, ?>) outcome.getValue()).containsKey("__plugin_error__"));
        // 缺失插件计数归并到 unknown 标签，防指标基数爆炸（与 ENRICH 同纪律）
        Assertions.assertTrue(registry.find("radar_plugin_executions_total")
                .tags("plugin", "NO_SUCH_MODEL_XYZ").counter() == null);
        Assertions.assertEquals(1.0, registry.get("radar_plugin_executions_total")
                .tag("plugin", "unknown").tag("result", "not_found").counter().count());
    }

    @Test
    @DisplayName("评分插件执行异常：isolated 模式错误标记，事件链路继续")
    public void pluginFailureIsolated() {
        ReflectionTestUtils.setField(modelExecutor, "isolation", "isolated");
        FeatureOutcome outcome = modelExecutor.execute(feature("BOOM"), Map.of(), Map.of());
        Assertions.assertTrue(((Map<?, ?>) outcome.getValue()).containsKey("__plugin_error__"));
        Assertions.assertEquals(1.0, registry.get("radar_plugin_executions_total")
                .tag("plugin", "BOOM").tag("result", "fail").counter().count());
    }

    @Test
    @DisplayName("strict 模式：评分插件失败上抛 FeatureIsolationException（事件失败）")
    public void strictFailsEvent() {
        ReflectionTestUtils.setField(modelExecutor, "isolation", "strict");
        Assertions.assertThrows(FeatureIsolationException.class,
                () -> modelExecutor.execute(feature("BOOM"), Map.of(), Map.of()));
    }

    @Test
    @DisplayName("注册表按 type 分发：MODEL → ModelExecutor（编排层零改动验证）")
    public void registeredAsModelType() {
        FeatureExecutorRegistry holder = new FeatureExecutorRegistry(List.of(modelExecutor, new EnrichExecutor()));
        Assertions.assertSame(modelExecutor, holder.get(FeatureType.MODEL));
        Assertions.assertNotNull(holder.get(FeatureType.ENRICH), "ENRICH 分发不受影响");
    }
}
