package com.pgmmers.radar.service.ai.client;

import org.springframework.web.client.ResourceAccessException;

import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;

/**
 * AI 端点错误分类（v7.0 本地化）：把底层异常归为有限类别，
 * 上层（AiConfigServiceImpl）按类别取本地化文案——失败原因必须用户能懂，
 * 不让裸异常（堆栈/英文 HttpClient 信息）冒到界面。
 *
 * <p>纯静态函数，无 Spring 依赖，便于 L1 单测。</p>
 *
 * @since 7.0.0
 */
public final class AiErrorTranslator {

    /** 错误类别（与 messages.properties 的 admin.ai.err.* 一一对应）。 */
    public enum Kind {
        /** 连不上（连接拒绝/域名解析失败） */
        CONNECT,
        /** 超时（连接或读超时） */
        TIMEOUT,
        /** 鉴权失败（HTTP 401/403） */
        AUTH,
        /** 端点或模型不存在（HTTP 404） */
        NOT_FOUND,
        /** 其他 HTTP 错误（原文透出） */
        HTTP,
        /** 未知（原文透出） */
        OTHER
    }

    private AiErrorTranslator() {
    }

    /** 归类端点调用异常。 */
    public static Kind classify(Exception e) {
        if (e instanceof ResourceAccessException rae) {
            Throwable cause = rae.getCause();
            if (cause instanceof SocketTimeoutException) {
                return Kind.TIMEOUT;
            }
            if (cause instanceof ConnectException || cause instanceof UnknownHostException) {
                return Kind.CONNECT;
            }
            String msg = cause == null ? rae.getMessage() : cause.getMessage();
            if (msg != null && msg.toLowerCase().contains("timed out")) {
                return Kind.TIMEOUT;
            }
            return Kind.CONNECT;
        }
        if (e instanceof OpenAiCompatClient.AiEndpointException aee) {
            if (aee.getStatus() == 401 || aee.getStatus() == 403) {
                return Kind.AUTH;
            }
            if (aee.getStatus() == 404) {
                return Kind.NOT_FOUND;
            }
            return Kind.HTTP;
        }
        return Kind.OTHER;
    }
}
