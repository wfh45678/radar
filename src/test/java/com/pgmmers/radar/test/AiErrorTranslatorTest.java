package com.pgmmers.radar.test;

import com.pgmmers.radar.service.ai.client.AiErrorTranslator;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.ResourceAccessException;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;

/**
 * L1 纯单测（v7.0 本地化）：端点异常 → 可读类别归类。
 * 类别决定 messages.properties 的 admin.ai.err.* 文案选择。
 */
public class AiErrorTranslatorTest {

    @Test
    @DisplayName("连接拒绝/域名解析失败 → CONNECT")
    public void connectFailures() {
        Assertions.assertEquals(AiErrorTranslator.Kind.CONNECT, AiErrorTranslator.classify(
                new ResourceAccessException("I/O error", new ConnectException("Connection refused"))));
        Assertions.assertEquals(AiErrorTranslator.Kind.CONNECT, AiErrorTranslator.classify(
                new ResourceAccessException("I/O error", new UnknownHostException("no.such.host"))));
    }

    @Test
    @DisplayName("读超时 → TIMEOUT")
    public void timeoutFailure() {
        Assertions.assertEquals(AiErrorTranslator.Kind.TIMEOUT, AiErrorTranslator.classify(
                new ResourceAccessException("I/O error", new SocketTimeoutException("Read timed out"))));
    }

    @Test
    @DisplayName("HTTP 401/403 → AUTH；404 → NOT_FOUND；500 → HTTP")
    public void endpointStatusMapping() {
        Assertions.assertEquals(AiErrorTranslator.Kind.AUTH, AiErrorTranslator.classify(
                new OpenAiCompatClient.AiEndpointException(401, "x")));
        Assertions.assertEquals(AiErrorTranslator.Kind.AUTH, AiErrorTranslator.classify(
                new OpenAiCompatClient.AiEndpointException(403, "x")));
        Assertions.assertEquals(AiErrorTranslator.Kind.NOT_FOUND, AiErrorTranslator.classify(
                new OpenAiCompatClient.AiEndpointException(404, "x")));
        Assertions.assertEquals(AiErrorTranslator.Kind.HTTP, AiErrorTranslator.classify(
                new OpenAiCompatClient.AiEndpointException(500, "x")));
    }

    @Test
    @DisplayName("未知异常 → OTHER")
    public void otherFallback() {
        Assertions.assertEquals(AiErrorTranslator.Kind.OTHER, AiErrorTranslator.classify(
                new RuntimeException("boom")));
    }
}
