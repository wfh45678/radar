package com.pgmmers.radar.test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 测试工具（v6.0）：JSON 字符串 → JsonNode。
 */
public final class TestSupport {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private TestSupport() {
    }

    public static JsonNode json(String text) {
        try {
            return MAPPER.readTree(text);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
