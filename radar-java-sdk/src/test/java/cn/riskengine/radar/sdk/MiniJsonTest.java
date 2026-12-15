package cn.riskengine.radar.sdk;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** MiniJson 有限子集解析/序列化回归。 */
class MiniJsonTest {

    @Test
    void parseRoundTrip() {
        String json = "{\"success\":true,\"code\":\"100\",\"msg\":\"\",\"data\":{},"
                + "\"hitsDetail\":{\"s1\":[{\"key\":\"R001\",\"value\":30.5,\"desc\":\"命中\\\"规则\\\"\"}]},"
                + "\"n\":42,\"neg\":-3,\"arr\":[1,2,null]}";
        Object parsed = MiniJson.parse(json);
        String written = MiniJson.write(parsed);
        Object reparsed = MiniJson.parse(written);
        assertEquals(((Map<?, ?>) parsed).keySet(), ((Map<?, ?>) reparsed).keySet());
        @SuppressWarnings("unchecked")
        Map<String, Object> map = (Map<String, Object>) reparsed;
        assertEquals(Boolean.TRUE, map.get("success"));
        assertEquals("100", map.get("code"));
        assertEquals(42L, map.get("n"));
        assertEquals(-3L, map.get("neg"));
        assertEquals(3, ((List<?>) map.get("arr")).size());
    }

    @Test
    void writeEscapesSpecials() {
        String json = MiniJson.write(Map.of("desc", "命中\"规则\"\n换行"));
        assertTrue(json.contains("\\\"规则\\\""));
        assertTrue(json.contains("\\n"));
        assertEquals("命中\"规则\"\n换行", ((Map<?, ?>) MiniJson.parse(json)).get("desc"));
    }
}
