package com.pgmmers.radar.test;

import com.pgmmers.radar.interceptor.JsonWebTokenService;
import com.pgmmers.radar.interceptor.TokenBody;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

/**
 * token 滑动续期 L1：临期重签（claims 原样保留）/ 寿命充足不重签 / 已过期不抛只返回 null。
 */
class TokenSlidingRenewTest {

    private JsonWebTokenService service;

    @BeforeEach
    void setUp() {
        service = new JsonWebTokenService("HS256", "unit-test-secret");
    }

    private String tokenWithTtl(long seconds) {
        Map<String, Object> props = new HashMap<>();
        props.put("code", "tester");
        return service.createToken(new TokenBody("tester", "tester", "", seconds, props));
    }

    @Test
    void renewsNearExpiryToken() {
        // 剩余 10 分钟，低于 30 分钟阈值 → 重签
        String renewed = service.renewTokenIfNearExpiry(tokenWithTtl(10 * 60));
        assertNotNull(renewed);
        TokenBody body = service.validateToken(renewed);
        assertEquals("tester", body.getSubject());
        // claims 原样保留（code 透传，改密码拉黑语义不破坏）
        assertEquals("tester", body.getAdditionalProperties().get("code"));
    }

    @Test
    void skipsFreshToken() {
        // 剩余 1.5 小时，高于阈值 → 不重签
        assertNull(service.renewTokenIfNearExpiry(tokenWithTtl(90 * 60)));
    }

    @Test
    void tolerantToExpiredToken() {
        // 已过期 token 校验会抛，但续期检查只返回 null（拦截器前置已拦截，此处为纵深防御）
        String expired = service.createToken(new TokenBody("tester", "tester", "", -60, new HashMap<>()));
        assertNull(service.renewTokenIfNearExpiry(expired));
    }
}
