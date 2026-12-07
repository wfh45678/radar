package com.pgmmers.radar.test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pgmmers.radar.service.engine.strategy.ConditionEvaluator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * L2 种子回归（v5.3 起接管已退役的 Groovy4SeedScriptTest）：
 * 从 radar-init.sql 提取规则条件树 JSON（engine_rule.RULE_DEFINITION），断言
 * ① JSON 可解析；② 条件树结构合法；③ ConditionEvaluator 用合成数据求值不抛异常。
 * 合成数据构造沿袭原 Groovy4SeedScriptTest 模式（按 column 引用预填 fields/features/lists）。
 */
public class SeedRuleDefinitionTest {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    /** 引号感知切分 SQL 位置式元组字段。 */
    private static List<String> splitTuple(String body) {
        List<String> fields = new ArrayList<>();
        StringBuilder buf = new StringBuilder();
        int i = 0;
        boolean inStr = false;
        while (i < body.length()) {
            char c = body.charAt(i);
            if (inStr) {
                buf.append(c);
                if (c == '\\' && i + 1 < body.length()) {
                    buf.append(body.charAt(i + 1));
                    i += 2;
                    continue;
                }
                if (c == '\'') {
                    if (i + 1 < body.length() && body.charAt(i + 1) == '\'') {
                        buf.append('\'');
                        i += 2;
                        continue;
                    }
                    inStr = false;
                }
                i += 1;
                continue;
            }
            if (c == '\'') {
                inStr = true;
                buf.append(c);
            } else if (c == ',') {
                fields.add(buf.toString());
                buf.setLength(0);
            } else {
                buf.append(c);
            }
            i += 1;
        }
        fields.add(buf.toString());
        return fields;
    }

    /** SQL 字面量还原（\\n/\\\"/\\\\ 等转义反转义）。 */
    private static String unescape(String field) {
        String body = field.trim();
        if (body.startsWith("'") && body.endsWith("'")) {
            body = body.substring(1, body.length() - 1);
        }
        StringBuilder out = new StringBuilder();
        int i = 0;
        while (i < body.length()) {
            char c = body.charAt(i);
            if (c == '\\' && i + 1 < body.length()) {
                char n = body.charAt(i + 1);
                out.append(switch (n) {
                    case 'n' -> '\n';
                    case 't' -> '\t';
                    case 'r' -> '\r';
                    default -> n;
                });
                i += 2;
                continue;
            }
            out.append(c);
            i += 1;
        }
        return out.toString();
    }

    /** 从 init.sql 提取全部规则条件树 JSON（RULE_DEFINITION 列，0-based 12）。 */
    private List<JsonNode> extractSeedDefinitions() throws IOException {
        // Windows autocrlf 检出为 CRLF 时 ";\n" 匹配不到 → 扫描越过语句边界把别表元组当规则元组
        // （本地 12 列假失败、CI LF 绿）——读入后统一 LF，两端行为一致
        String sql = Files.readString(Path.of("sql/radar-init.sql"), StandardCharsets.UTF_8)
                .replace("\r\n", "\n");
        int insert = sql.indexOf("INSERT INTO `engine_rule` VALUES ");
        assertTrue(insert >= 0, "engine_rule 种子缺失");
        int end = sql.indexOf(";\n", insert);
        String body = sql.substring(insert, end > 0 ? end : sql.length());

        List<JsonNode> defs = new ArrayList<>();
        int depth = 0;
        boolean inStr = false;
        int start = -1;
        int i = 0;
        while (i < body.length()) {
            char c = body.charAt(i);
            if (inStr) {
                if (c == '\\' && i + 1 < body.length()) {
                    i += 2;
                    continue;
                }
                if (c == '\'') {
                    inStr = false;
                }
            } else {
                if (c == '\'') {
                    inStr = true;
                } else if (c == '(') {
                    if (depth == 0) {
                        start = i + 1;
                    }
                    depth += 1;
                } else if (c == ')') {
                    depth -= 1;
                    if (depth == 0) {
                        List<String> fields = splitTuple(body.substring(start, i));
                        assertEquals(15, fields.size(), "元组列数异常");
                        // v5.3 双括号回归守卫：ID 必须为纯数字（((85,...)) 形态会让首字段混入 '('
                        // ——本地无 MySQL 导库验证，此断言拦住 Testcontainers/MySQL 8 import ERROR 1136 级别的基线损坏）
                        assertTrue(fields.get(0).matches("\\d+"), "ID 字段应为纯数字: " + fields.get(0));
                        assertTrue(fields.get(fields.size() - 1).matches("'\\d{4}-\\d{2}-\\d{2}.*'"),
                                "UPDATE_TIME 字段形态异常: " + fields.get(fields.size() - 1));
                        String ruleDef = unescape(fields.get(12));
                        assertNotNull(ruleDef);
                        JsonNode node = MAPPER.readTree(ruleDef);
                        defs.add(node);
                    }
                }
            }
            i += 1;
        }
        return defs;
    }

    /** 按条件树中的 features.<key>/fields.<key> 列引用构造合成数据（求值不抛异常用）。 */
    private Map<String, Map<String, ?>> syntheticData(List<JsonNode> definitions) {
        Map<String, Object> fields = new HashMap<>();
        Map<String, Object> features = new HashMap<>();
        Map<String, Object> lists = new HashMap<>();
        String json = definitions.toString();
        Matcher m = Pattern.compile("\"column\":\"(\\w+)\\.(\\w+)\"").matcher(json);
        while (m.find()) {
            String bucket = m.group(1);
            String key = m.group(2);
            switch (bucket) {
            case "fields":
                fields.putIfAbsent(key, "");
                break;
            case "features":
            case "abstractions":
            case "preItems":
                features.putIfAbsent(key, 0);
                break;
            default:
            }
        }
        // InList 常量：value 即名单名 → 预填空 Map
        Matcher lm = Pattern.compile("\"value\":\"(\\w+)\"\\}").matcher(json);
        while (lm.find()) {
            lists.putIfAbsent(lm.group(1), new HashMap<String, Object>());
        }
        Map<String, Map<String, Object>> data = new HashMap<>();
        data.put("fields", fields);
        data.put("features", features);
        data.put("lists", lists);
        return (Map) data;
    }

    @Test
    @DisplayName("种子规则条件树：可解析 + 结构合法")
    void seedDefinitionsParseable() throws IOException {
        List<JsonNode> defs = extractSeedDefinitions();
        assertTrue(defs.size() >= 20, "种子规则条件树数量异常偏少: " + defs.size());
        for (JsonNode node : defs) {
            assertTrue(node.has("class"), "条件树缺 class: " + node);
        }
    }

    @Test
    @DisplayName("种子规则条件树：ConditionEvaluator 合成数据求值不抛异常")
    void seedDefinitionsEvaluable() throws IOException {
        List<JsonNode> defs = extractSeedDefinitions();
        Map<String, Map<String, ?>> data = syntheticData(defs);
        int evaluated = 0;
        for (JsonNode node : defs) {
            // 求值不抛异常即通过（true/false 均合法；命名 filter 语义由 parse 测试覆盖）
            ConditionEvaluator.evaluate(node, data, Map.of());
            evaluated++;
        }
        assertEquals(defs.size(), evaluated);
    }


}
