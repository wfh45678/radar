package com.pgmmers.radar.support;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

/**
 * L3 全链路集成测试：复刻 v2.0 冒烟回归场景——
 * 注册 → 登录(JWT) → 模板列表 → copy 模板 → build → enable → 事件上传 → 规则命中
 * → getScore → 命中报表。
 *
 * <p>验证码按冒烟回归同款方式绕过：直接向 Redis 写入
 * {@code log_captcha_<CODE>}（CacheService.validateCaptcha 只查该键存在性）。</p>
 *
 * <p>有序执行（@Order + PER_CLASS 保持登录态字段），各步骤断言失败即中止，输出携带接口返回原文便于定位。</p>
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class EngineFullChainTest extends AbstractIntegrationTest {

    private static final String CAPTCHA = "ITCAP";
    private static final String UNIQUE = String.valueOf(System.currentTimeMillis());
    private static final String LOGIN_NAME = "it_user_" + UNIQUE;
    private static final String PASSWORD = "it_pass_" + UNIQUE;
    private static final String MODEL_LABEL = "IT全链路_" + UNIQUE;
    private static final String REQ_ID = "it_req_" + UNIQUE;

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private StringRedisTemplate redis;

    private String authToken;

    private String demoEventJson() {
        return "{\n"
                + "  \"eventId\":\"" + REQ_ID + "\", \"mobile\":\"18516249909\", \"userId\":\"" + LOGIN_NAME + "\",\n"
                + "  \"eventTime\":" + System.currentTimeMillis() + ", \"userIP\":\"180.175.166.148\",\n"
                + "  \"deviceId\": \"SDKSKDSLD-ASDFA-32348235\", \"os\":\"ios\", \"amount\":500.0,\n"
                + "  \"channel\":\"alipay\"\n"
                + "}";
    }

    private ResponseEntity<String> exchange(HttpMethod method, String url, HttpEntity<?> entity) {
        return rest.exchange(url, method, entity, String.class);
    }

    private HttpEntity<Object> withAuth(Object body) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("x-auth-token", authToken);
        if (body instanceof MultiValueMap) {
            headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        } else {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        return new HttpEntity<>(body, headers);
    }

    private JSONObject parse(ResponseEntity<String> response, String step) {
        assertNotNull(response.getBody(), step + " 无响应体");
        JSONObject json = JSONObject.parseObject(response.getBody());
        assertTrue(json.getBooleanValue("success"),
                step + " 失败: " + response.getBody());
        return json;
    }

    @Test
    @Order(1)
    void step1_registerAndLogin() {
        // 验证码直写 Redis（键格式见 CacheServiceImpl.LOGIN_CAPTCHA_PREFIX）
        redis.opsForValue().set("log_captcha_" + CAPTCHA, CAPTCHA, Duration.ofMinutes(2));

        MultiValueMap<String, String> registForm = new LinkedMultiValueMap<>();
        registForm.add("loginName", LOGIN_NAME);
        registForm.add("passwd", PASSWORD);
        registForm.add("verifyPasswd", PASSWORD);
        registForm.add("captcha", CAPTCHA);
        parse(exchange(HttpMethod.POST, "/services/v1/user/regist",
                new HttpEntity<>(registForm, formHeaders())), "注册");

        MultiValueMap<String, String> loginForm = new LinkedMultiValueMap<>();
        loginForm.add("loginName", LOGIN_NAME);
        loginForm.add("passwd", PASSWORD);
        loginForm.add("captcha", CAPTCHA);
        JSONObject login = parse(exchange(HttpMethod.POST, "/services/v1/user/login",
                new HttpEntity<>(loginForm, formHeaders())), "登录");
        authToken = login.getJSONObject("data").getString("x-auth-token");
        assertNotNull(authToken, "登录应返回 x-auth-token");
    }

    private HttpHeaders formHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);
        return headers;
    }

    @Test
    @Order(2)
    void step2_copyTemplateBuildAndEnable() {
        assertTrue(authToken != null, "依赖 step1 登录态");
        // 模板列表应包含种子模板 103
        JSONObject templates = parse(exchange(HttpMethod.GET, "/services/v1/scenario/list/template",
                withAuth(null)), "模板列表");
        JSONArray scenarioList = templates.getJSONObject("data").getJSONArray("scenarioList");
        assertTrue(scenarioList != null && !scenarioList.isEmpty(), "模板列表为空");
        long templateId = scenarioList.stream()
                .mapToLong(t -> ((JSONObject) t).getLongValue("id"))
                .filter(id -> id == 103L)
                .findFirst()
                .orElseThrow(() -> new AssertionError("种子模板 103 不存在: " + scenarioList));

        // copy
        JSONObject copyBody = new JSONObject();
        copyBody.put("id", templateId);
        copyBody.put("scenarioName", "IT链路模型_" + UNIQUE);
        copyBody.put("label", MODEL_LABEL);
        parse(exchange(HttpMethod.POST, "/services/v1/scenario/copy",
                withAuth(copyBody.toJSONString())), "copy 模板");

        // 从模型列表找到新模型（含 GUID）
        JSONObject list = parse(exchange(HttpMethod.GET, "/services/v1/scenario/list",
                withAuth(null)), "模型列表");
        JSONArray rows = list.getJSONObject("data").getJSONArray("scenarioList");
        if (rows == null) {
            rows = list.getJSONObject("data").getJSONArray("list");
        }
        assertNotNull(rows, "模型列表数据缺失: " + list);
        JSONObject copied = rows.stream()
                .map(r -> (JSONObject) r)
                .filter(r -> MODEL_LABEL.equals(r.getString("label")))
                .findFirst()
                .orElseThrow(() -> new AssertionError("copy 后未找到模型: " + list));
        Long scenarioId = copied.getLong("id");
        String scenarioGuid = copied.getString("guid");
        assertNotNull(scenarioId, "新模型 id 缺失");
        assertNotNull(scenarioGuid, "新模型 GUID 缺失");

        parse(exchange(HttpMethod.POST, "/services/v1/scenario/build/" + scenarioId,
                withAuth(null)), "build");
        parse(exchange(HttpMethod.POST, "/services/v1/scenario/enable/" + scenarioId,
                withAuth(null)), "enable");
    }

    @Test
    @Order(3)
    void step3_uploadEventAndGetScoreAndReport() {
        assertTrue(authToken != null, "依赖 step1 登录态");
        // 重新定位新模型（step2 的局部变量不跨方法）
        JSONObject list = parse(exchange(HttpMethod.GET, "/services/v1/scenario/list",
                withAuth(null)), "模型列表");
        JSONArray rows = list.getJSONObject("data").getJSONArray("scenarioList");
        if (rows == null) {
            rows = list.getJSONObject("data").getJSONArray("list");
        }
        JSONObject copied = rows.stream()
                .map(r -> (JSONObject) r)
                .filter(r -> MODEL_LABEL.equals(r.getString("label")))
                .findFirst()
                .orElseThrow(() -> new AssertionError("未找到 copy 的模型"));
        Long scenarioId = copied.getLong("id");
        String scenarioGuid = copied.getString("guid");

        // 事件上传（公开接口，表单参数；两条——频次类规则需第二笔才达阈值，同 v2.0 冒烟口径）
        MultiValueMap<String, String> uploadForm = new LinkedMultiValueMap<>();
        uploadForm.add("scenarioGuid", scenarioGuid);
        uploadForm.add("reqId", REQ_ID);
        uploadForm.add("jsonInfo", demoEventJson());
        JSONObject upload = parse(exchange(HttpMethod.POST, "/services/v1/uploadInfo",
                new HttpEntity<>(uploadForm, formHeaders())), "事件上传1");

        MultiValueMap<String, String> uploadForm2 = new LinkedMultiValueMap<>();
        uploadForm2.add("scenarioGuid", scenarioGuid);
        uploadForm2.add("reqId", REQ_ID + "_b");
        uploadForm2.add("jsonInfo", demoEventJson().replace("\"eventId\":\"" + REQ_ID + "\"",
                "\"eventId\":\"" + REQ_ID + "_b\""));
        JSONObject upload2 = parse(exchange(HttpMethod.POST, "/services/v1/uploadInfo",
                new HttpEntity<>(uploadForm2, formHeaders())), "事件上传2");
        // strategies 键为 v4.1 引擎对外契约（v4.0 为 activations，随特征工程统一更名）
        assertTrue(upload2.containsKey("strategies")
                        && !upload2.getJSONObject("strategies").isEmpty(),
                "上传结果应包含 strategies 决策: " + upload2);
        // features 键：ENRICH 特征产出（ipLocationPre 等）合并入 features 命名空间
        assertTrue(upload2.containsKey("features"),
                "上传结果应包含 features: " + upload2);

        // getScore（Redis 通道）
        JSONObject score = parse(exchange(HttpMethod.GET,
                "/services/v1/getScore?scenarioGuid=" + scenarioGuid + "&reqId=" + REQ_ID,
                withAuth(null)), "getScore");
        assertNotNull(score.getJSONObject("data"), "getScore 数据缺失: " + score);

        // 规则命中报表
        String begin = LocalDateTime.now().minusDays(1).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
        String end = LocalDateTime.now().plusDays(1).format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
        Map<String, Object> query = new HashMap<>();
        query.put("scenarioId", scenarioId);
        query.put("beginTime", begin);
        query.put("endTime", end);
        parse(exchange(HttpMethod.POST, "/services/v1/rule/hitsSort/" + scenarioId,
                withAuth(new JSONObject(query).toJSONString())), "hitsSort 报表");

        // 事件检索（ES 通道，异步落库留缓冲，容忍一次空结果）
        Map<String, Object> search = new HashMap<>();
        search.put("scenarioId", scenarioId);
        search.put("beginTime", begin);
        search.put("endTime", end);
        JSONObject events = parse(exchange(HttpMethod.POST, "/services/v1/event/query",
                withAuth(new JSONObject(search).toJSONString())), "事件检索");
        JSONObject eventData = events.getJSONObject("data");
        assertFalse(eventData == null, "事件检索数据缺失");
    }

    /**
     * v4.0 策略类型全链路：导入 transaction-risk 官方模板（含 规则集+评分卡+决策树 三种类型）
     * → build → enable → 事件上传 → 断言三种策略均产出决策与命中明细
     * （评分卡 hitsDetail 为 feature_* 特征分箱，决策树为 node_* 访问路径）。
     */
    @Test
    @Order(4)
    void step4_strategyTypesEndToEnd() {
        assertTrue(authToken != null, "依赖 step1 登录态");
        // 模板库应含 transaction-risk（v4.0 起该模板覆盖三种策略类型）
        JSONObject library = parse(exchange(HttpMethod.GET, "/services/v1/scenario/templates",
                withAuth(null)), "模板库");
        JSONArray templateList = library.getJSONObject("data").getJSONArray("list");
        if (templateList == null) {
            templateList = library.getJSONObject("data").getJSONArray("templates");
        }
        assertNotNull(templateList, "模板库列表缺失: " + library);
        assertTrue(templateList.stream().map(t -> (JSONObject) t)
                        .anyMatch(t -> "transaction-risk".equals(t.getString("key"))),
                "模板库缺少 transaction-risk: " + templateList);

        // 导入（label/scenarioName 仅用于本次回查定位，label 唯一；
        // scenarioName 受 engine_scenario.MODEL_NAME varchar(30) 前置校验约束，前缀必须 <=17 字符）
        JSONObject imported = parse(exchange(HttpMethod.POST,
                "/services/v1/scenario/templates/transaction-risk/import?scenarioName=it_sty_" + UNIQUE,
                withAuth(null)), "模板导入");
        Long treeModelId = imported.getJSONObject("data").getLong("id");
        assertNotNull(treeModelId, "导入模板应返回新模型 id: " + imported);

        parse(exchange(HttpMethod.POST, "/services/v1/scenario/build/" + treeModelId,
                withAuth(null)), "策略类型模板 build");
        parse(exchange(HttpMethod.POST, "/services/v1/scenario/enable/" + treeModelId,
                withAuth(null)), "策略类型模板 enable");

        // v5.4：MODEL 模型评分特征端到端——轻量级路线为插件委托（真实评分插件见 samples/radar-plugin-demo），
        // 此处以 SUBSTRING(0,2) 顶替评分插件，验证 MODEL 类型经 ANALYSIS 编排 → ModelExecutor
        // → features.model_score 全链路落点（特征保存即生效，无需 rebuild）
        JSONObject modelFeature = new JSONObject();
        modelFeature.put("id", null);
        modelFeature.put("scenarioId", treeModelId);
        modelFeature.put("featureName", "model_score");
        modelFeature.put("label", "模型评分");
        modelFeature.put("type", "MODEL");
        modelFeature.put("orderNo", 99);
        modelFeature.put("status", 1);
        JSONObject modelDef = new JSONObject();
        modelDef.put("plugin", "SUBSTRING");
        JSONObject modelArgs = new JSONObject();
        modelArgs.put("start", 0);
        modelArgs.put("end", 2);
        modelDef.put("args", modelArgs);
        JSONArray modelSources = new JSONArray();
        modelSources.add("fields.mobile");
        modelDef.put("sourceFields", modelSources);
        modelFeature.put("definition", modelDef);
        parse(exchange(HttpMethod.PUT, "/services/v1/feature",
                withAuth(modelFeature.toJSONString())), "MODEL 特征创建");

        // 取 GUID 上传事件
        JSONObject modelDetail = parse(exchange(HttpMethod.GET, "/services/v1/scenario/" + treeModelId,
                withAuth(null)), "模板模型详情");
        String treeGuid = modelDetail.getJSONObject("data").getJSONObject("model").getString("guid");
        assertNotNull(treeGuid, "模板模型 GUID 缺失");

        String reqId = "it_types_" + UNIQUE;
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("scenarioGuid", treeGuid);
        form.add("reqId", reqId);
        form.add("jsonInfo", demoEventJson().replace("\"eventId\":\"" + REQ_ID + "\"", "\"eventId\":\"" + reqId + "\""));
        JSONObject upload = parse(exchange(HttpMethod.POST, "/services/v1/uploadInfo",
                new HttpEntity<>(form, formHeaders())), "策略类型事件上传");

        // 三种策略类型都应产出决策（键为策略名）
        JSONObject strategies = upload.getJSONObject("strategies");
        assertNotNull(strategies, "决策结果缺失: " + upload);
        assertTrue(strategies.containsKey("transaction_exception"), "规则集策略未产出决策: " + strategies);
        assertTrue(strategies.containsKey("transaction_scorecard"), "评分卡策略未产出决策: " + strategies);
        assertTrue(strategies.containsKey("transaction_tree"), "决策树策略未产出决策: " + strategies);

        // 评分卡：特征分箱明细；首笔事件（频次=1、金额=500）总分 480 → pass。
        // 契约（五执行器一致）：HitObject.key=DEFINITION 实体标识裸名，hits2 map 键才带 feature_ 前缀
        assertEquals("pass", strategies.getJSONObject("transaction_scorecard").getString("risk"),
                "评分卡决策与预期不符: " + strategies);
        JSONArray scorecardHits = upload.getJSONObject("hitsDetail").getJSONArray("transaction_scorecard");
        assertNotNull(scorecardHits, "评分卡命中明细缺失");
        String scorecardKeys = scorecardHits.stream().map(h -> ((JSONObject) h).getString("key"))
                .sorted().reduce((a, b) -> a + "," + b).orElse("");
        assertEquals("f_ip_amt,f_ip_qty,f_order_amt", scorecardKeys,
                "评分卡明细 key 应为模板特征名: " + scorecardHits);

        // 决策树：路径明细（key=裸 nodeId，hits2 map 键带 node_ 前缀）；白名单为空必走 N 分支，容忍 pass/reject
        String treeRisk = strategies.getJSONObject("transaction_tree").getString("risk");
        assertTrue("pass".equals(treeRisk) || "reject".equals(treeRisk),
                "决策树决策异常: " + strategies);
        // features 命名空间：ENRICH 多列（ipLocationPre）与 AGGREGATE 标量并存
        JSONObject features = upload.getJSONObject("features");
        assertNotNull(features, "features 缺失: " + upload);
        assertTrue(features.containsKey("tran_ip_1_day_qty") || features.containsKey("log_ip_1_day_qty"),
                "AGGREGATE 特征产出缺失: " + features);
        // v5.4：MODEL 特征产出（委托 SUBSTRING 于 fields.mobile 前 2 位 → "18"）
        assertEquals("18", features.getString("model_score"),
                "MODEL 特征产出缺失或值不符: " + features);
        JSONArray treeHits = upload.getJSONObject("hitsDetail").getJSONArray("transaction_tree");
        assertNotNull(treeHits, "决策树命中明细缺失");
        assertTrue(treeHits.stream().map(h -> ((JSONObject) h).getString("key"))
                        .anyMatch(k -> "n1".equals(k)),
                "决策树明细应含根节点路径: " + treeHits);
    }
}
