package com.radar.plugin.demo.commercial;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.radar.plugin.api.FeatureException;
import com.radar.plugin.api.FeatureProcessor;
import com.radar.plugin.api.FeatureResponse;
import com.radar.plugin.testkit.FeatureRequestBuilder;
import com.radar.plugin.testkit.MockHttpTool;
import com.radar.plugin.testkit.RecordingCache;
import com.radar.plugin.testkit.TestContexts;
import java.util.Map;
import org.junit.jupiter.api.Test;

/**
 * 商业连接器范本单测：MockHttpTool 桩外呼、RecordingCache 断言缓存、
 * FeatureRequestBuilder 构造入参——覆盖计费插件的四个关键面：
 * 正常映射、缓存省费、供应商错误识别、入参校验隔离。
 */
class MobileLocationProPluginTest {

    /** 聚合数据形状的成功响应（默认端点的行业通行示例）。 */
    private static final String OK_BODY =
            "{\"resultcode\":\"200\",\"reason\":\"成功的返回\","
                    + "\"result\":{\"province\":\"浙江\",\"city\":\"杭州\","
                    + "\"areacode\":\"0571\",\"zip\":\"310000\",\"company\":\"移动\"}}";

    /** 供应商错误响应（Key 无效）。 */
    private static final String BAD_KEY_BODY =
            "{\"resultcode\":\"101\",\"reason\":\"错误的请求KEY\",\"result\":null,"
                    + "\"error_code\":\"10001\"}";

    private static FeatureRequestBuilder request(String phone) {
        return FeatureRequestBuilder.create()
                .modelId(99L)
                .destField("mobileLoc")
                .sourceField("phone", phone)
                .arg("apiKey", "test-key");
    }

    @Test
    void shouldMapLocationColumns() throws FeatureException {
        MockHttpTool http = new MockHttpTool()
                .stub(MobileLocationProPlugin.DEFAULT_BASE_URL, 200, OK_BODY);
        FeatureProcessor processor = new MobileLocationProPlugin();

        FeatureResponse result = processor.execute(
                request("13800138000").build(),
                TestContexts.context(http, new RecordingCache()));

        @SuppressWarnings("unchecked")
        Map<String, Object> payload = (Map<String, Object>) result.getPayload();
        assertEquals("浙江", payload.get("PROVINCE"));
        assertEquals("杭州", payload.get("CITY"));
        assertEquals("移动", payload.get("ISP"));
        assertEquals("310000", payload.get("ZIP"));
        // 外呼真实发生一次，URL 携带鉴权与查询参数（BYO Key 走 query）
        assertEquals(1, http.calls().size());
        assertEquals("GET", http.calls().get(0).method());
        assertEquals(MobileLocationProPlugin.buildUrl(
                MobileLocationProPlugin.DEFAULT_BASE_URL, "13800138000", "test-key"),
                http.calls().get(0).url());
    }

    @Test
    void shouldHitLongCacheOnSecondCall() throws FeatureException {
        MockHttpTool http = new MockHttpTool()
                .stub(MobileLocationProPlugin.DEFAULT_BASE_URL, 200, OK_BODY);
        RecordingCache cache = new RecordingCache();
        FeatureProcessor processor = new MobileLocationProPlugin();
        var context = TestContexts.context(http, cache);
        var req = request("13800138000").build();

        processor.execute(req, context);
        processor.execute(req, context);

        // 归属地数据稳定（默认缓存 24h）：两次执行只应产生一次计费调用
        assertEquals(1, http.calls().size());
        assertEquals(1, cache.loads().size());
    }

    @Test
    void shouldIsolateWhenApiKeyRejected() {
        MockHttpTool http = new MockHttpTool()
                .stub(MobileLocationProPlugin.DEFAULT_BASE_URL, 200, BAD_KEY_BODY);
        FeatureProcessor processor = new MobileLocationProPlugin();

        // 供应商拒绝（Key 无效/欠费）→ FeatureException 隔离，事件链路不受影响
        FeatureException e = assertThrows(FeatureException.class, () -> processor.execute(
                request("13800138000").build(),
                TestContexts.context(http)));
        assertTrue(e.getMessage().contains("API Key 无效"));
        assertTrue(e.getMessage().contains("错误的请求KEY"));
    }

    @Test
    void shouldRejectInvalidPhoneBeforeBilling() {
        FeatureProcessor processor = new MobileLocationProPlugin();

        // 格式非法在本地校验拦截，不产生任何外呼（零计费）
        MockHttpTool http = new MockHttpTool();
        FeatureException e = assertThrows(FeatureException.class, () -> processor.execute(
                request("12345").build(),
                TestContexts.context(http)));
        assertTrue(e.getMessage().contains("手机号格式非法"));
        assertEquals(0, http.calls().size());
    }

    @Test
    void shouldNormalizePhoneWithCountryPrefix() throws FeatureException {
        MockHttpTool http = new MockHttpTool()
                .stub(MobileLocationProPlugin.DEFAULT_BASE_URL, 200, OK_BODY);
        FeatureProcessor processor = new MobileLocationProPlugin();

        processor.execute(request("+86 138-0013-8000").build(),
                TestContexts.context(http, new RecordingCache()));

        // +86 前缀与分隔符归一化后仍命中同一缓存键/同一 URL
        assertEquals(MobileLocationProPlugin.buildUrl(
                MobileLocationProPlugin.DEFAULT_BASE_URL, "13800138000", "test-key"),
                http.calls().get(0).url());
    }

    @Test
    void shouldFailWhenApiKeyMissing() {
        FeatureProcessor processor = new MobileLocationProPlugin();
        FeatureException e = assertThrows(FeatureException.class, () -> processor.execute(
                FeatureRequestBuilder.create()
                        .sourceField("phone", "13800138000")
                        .build(),
                TestContexts.context(new MockHttpTool())));
        assertEquals("未配置 apiKey（请向数据供应商申请后填入特征参数）", e.getMessage());
    }

    @Test
    void shouldFailIsolatedWhenRemoteDown() {
        MockHttpTool http = new MockHttpTool()
                .stub(MobileLocationProPlugin.DEFAULT_BASE_URL, 503, "service unavailable");
        FeatureProcessor processor = new MobileLocationProPlugin();

        FeatureException e = assertThrows(FeatureException.class, () -> processor.execute(
                request("13800138000").build(),
                TestContexts.context(http)));
        assertTrue(e.getMessage().contains("归属地接口调用失败"));
    }
}
