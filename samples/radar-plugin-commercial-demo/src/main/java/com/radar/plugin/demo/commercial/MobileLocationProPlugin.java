package com.radar.plugin.demo.commercial;

import com.radar.plugin.api.FeatureContext;
import com.radar.plugin.api.FeatureException;
import com.radar.plugin.api.FeatureMeta;
import com.radar.plugin.api.FeatureProcessor;
import com.radar.plugin.api.FeatureRequest;
import com.radar.plugin.api.FeatureResponse;
import com.radar.plugin.api.HttpResult;
import com.radar.plugin.api.KeyValueCache;
import com.radar.plugin.api.OutputColumn;
import com.radar.plugin.api.ParamDescriptor;
import com.radar.plugin.api.ParamType;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 商业连接器官方范本（2026-12）：手机号归属地实时查询。
 *
 * <p>演示「连接器开源 + 数据服务按量收费」模式的完整连接器形态
 * （入驻流程见 docs/vendor-guide.md），与本地号段库插件 MOBILE2LOCATION 互补：
 * 本地库数据静态、无运营商/归属变更信息；商业实时查询按量计费、数据更准。</p>
 *
 * <p>供应商适配三处（其余不动）：</p>
 * <ol>
 *   <li>{@code baseUrl} 默认值 → 你的服务端点；</li>
 *   <li>鉴权参数名（本范本 key= 走 query 参数）→ 你服务的鉴权形态；</li>
 *   <li>响应字段映射（{@code parse()} 里的正则）→ 你的响应结构。</li>
 * </ol>
 *
 * <p>商业连接器四个关键教学点：</p>
 * <ul>
 *   <li><b>API Key 承载</b>：{@code paramSchema} 声明 {@code apiKey}，用户在特征配置里填
 *       自己向供应商申请的 Key（BYO）；</li>
 *   <li><b>按量计费 → 客户端长缓存</b>：归属地数据基本不变，默认缓存 24 小时收敛调用费
 *       （{@code context.cache}）；</li>
 *   <li><b>失败隔离</b>：服务故障/欠费抛 {@code FeatureException}，引擎隔离并计数，
 *       事件链路不受影响（{@code destField} 写 {@code __plugin_error__}）；</li>
 *   <li><b>隐私</b>：手机号/API Key 不落插件日志，异常消息不回显完整响应体。</li>
 * </ul>
 *
 * <p>默认端点以聚合数据（apis.juhe.cn）的响应形状为示例——仅作演示锚点，供应商接入时
 * 替换为自有端点。JSON 解析用正则取数保持插件零依赖；需要解析复杂嵌套响应时，
 * 自带 JSON 库打进插件 jar（子优先类加载器隔离，不与引擎冲突）。</p>
 */
@FeatureMeta(key = "MOBILE_LOCATION_PRO", name = "手机号归属地查询",
        desc = "手机号实时归属地（省份/城市/运营商/邮编，商业数据服务，长缓存省调用费）",
        type = "JSON", remote = true,
        version = "1.0.0", provider = "radar-official")
public class MobileLocationProPlugin implements FeatureProcessor {

    /** 默认端点（聚合数据手机号归属地，响应形状的行业通行示例）。 */
    public static final String DEFAULT_BASE_URL = "https://apis.juhe.cn/mobile/get";

    /** 缓存名（与缓存内容解耦，升级响应结构时可换名防旧缓存污染）。 */
    static final String CACHE_NAME = "mobile-location-pro";

    /** 大陆手机号（归一化后 11 位）。 */
    private static final Pattern MOBILE = Pattern.compile("1[3-9]\\d{9}");

    /** 扁平字符串取数："province":"浙江" 形态（供应商响应映射适配点）。 */
    private static final Pattern PROVINCE = Pattern.compile("\"province\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern CITY = Pattern.compile("\"city\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern COMPANY = Pattern.compile("\"company\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern ZIP = Pattern.compile("\"zip\"\\s*:\\s*\"([^\"]*)\"");
    private static final Pattern REASON = Pattern.compile("\"reason\"\\s*:\\s*\"([^\"]*)\"");

    @Override
    public List<ParamDescriptor> paramSchema() {
        return List.of(
                ParamDescriptor.name("apiKey", "API Key").required()
                        .placeholder("供应商控制台申请，用户自带（BYO）").build(),
                ParamDescriptor.name("baseUrl", "服务端点")
                        .defaultValue(DEFAULT_BASE_URL)
                        .placeholder("替换为你接入的供应商端点").build(),
                ParamDescriptor.name("cacheMinutes", "缓存分钟数").type(ParamType.INTEGER)
                        .defaultValue("1440")
                        .placeholder("归属地数据稳定，长缓存省调用费").build());
    }

    @Override
    public List<OutputColumn> outputMeta() {
        return List.of(
                OutputColumn.of("PROVINCE", "省份"),
                OutputColumn.of("CITY", "城市"),
                OutputColumn.of("ISP", "运营商"),
                OutputColumn.of("ZIP", "邮编"));
    }

    @Override
    public FeatureResponse execute(FeatureRequest request, FeatureContext context) throws FeatureException {
        // 1. 手机号归一化与校验（支持 +86/86 前缀）；格式非法直接隔离，不发计费调用
        Object raw = request.getSourceFields().isEmpty() ? null : request.getSourceValues().get(0);
        String phone = normalizePhone(raw);
        if (phone == null) {
            throw new FeatureException("手机号格式非法（需大陆 11 位手机号）: " + raw);
        }
        // 2. API Key 校验：未配置直接隔离——打到供应商也是计费失败
        String apiKey = String.valueOf(request.getArgs().getOrDefault("apiKey", ""));
        if (apiKey.isBlank() || "null".equals(apiKey)) {
            throw new FeatureException("未配置 apiKey（请向数据供应商申请后填入特征参数）");
        }
        String baseUrl = String.valueOf(request.getArgs().getOrDefault("baseUrl", DEFAULT_BASE_URL));
        long cacheMinutes = parseCacheMinutes(request.getArgs().get("cacheMinutes"));

        // 3. 按手机号长缓存：同号二次查询零调用费。loader 不能抛受检异常，桥接转换保消息
        KeyValueCache cache = context.cache(CACHE_NAME, Duration.ofMinutes(cacheMinutes));
        Map<String, String> location;
        try {
            location = cache.get(phone, key -> {
                try {
                    return query(context, key, apiKey, baseUrl);
                } catch (FeatureException e) {
                    throw new FetchFailure(e.getMessage(), e);
                }
            });
        } catch (FetchFailure e) {
            throw new FeatureException(e.getMessage());
        }
        return FeatureResponse.of(new HashMap<>(location));
    }

    /** 归一化手机号：去空白与 +86/86 前缀，非法返回 null。 */
    static String normalizePhone(Object raw) {
        if (raw == null) {
            return null;
        }
        String s = String.valueOf(raw).trim().replaceAll("[\\s-]", "");
        if (s.startsWith("+86")) {
            s = s.substring(3);
        } else if (s.startsWith("86") && s.length() == 13) {
            s = s.substring(2);
        }
        return MOBILE.matcher(s).matches() ? s : null;
    }

    /** 查询一次供应商接口并映射为输出列（缓存未命中时调用）。 */
    private Map<String, String> query(FeatureContext context, String phone, String apiKey, String baseUrl)
            throws FeatureException {
        HttpResult response = context.http().get(buildUrl(baseUrl, phone, apiKey));
        if (response == null || !response.isOk()) {
            throw new FeatureException("归属地接口调用失败: "
                    + (response == null ? "null" : "HTTP " + response.getStatus()));
        }
        return parse(response.getBody());
    }

    /** 供测试断言 URL 形态。 */
    static String buildUrl(String baseUrl, String phone, String apiKey) {
        return baseUrl + "?phone=" + URLEncoder.encode(phone, StandardCharsets.UTF_8)
                + "&key=" + URLEncoder.encode(apiKey, StandardCharsets.UTF_8);
    }

    /** 响应映射（供应商适配点）：扁平正则取数 + 供应商错误识别。 */
    private Map<String, String> parse(String body) throws FeatureException {
        String province = first(PROVINCE, body);
        String city = first(CITY, body);
        if (province.isEmpty() || city.isEmpty()) {
            String reason = first(REASON, body);
            // 不回显完整响应体（可能含手机号等敏感信息），只带供应商 reason
            throw new FeatureException("API Key 无效、欠费或响应结构变更"
                    + (reason.isEmpty() ? "" : "（供应商返回: " + reason + "）"));
        }
        Map<String, String> result = new HashMap<>();
        result.put("PROVINCE", province);
        result.put("CITY", city);
        result.put("ISP", first(COMPANY, body));
        result.put("ZIP", first(ZIP, body));
        return result;
    }

    private static String first(Pattern pattern, String body) {
        Matcher matcher = pattern.matcher(body);
        return matcher.find() ? matcher.group(1) : "";
    }

    private long parseCacheMinutes(Object raw) throws FeatureException {
        if (raw == null || String.valueOf(raw).isBlank()) {
            return 1440L;
        }
        try {
            long minutes = Long.parseLong(String.valueOf(raw));
            if (minutes < 0) {
                throw new NumberFormatException();
            }
            return minutes;
        } catch (NumberFormatException e) {
            throw new FeatureException("cacheMinutes 需为非负整数");
        }
    }

    /** 缓存 loader 抛受检异常的桥接载体（FetchFailure → get 后转回 FeatureException）。 */
    private static final class FetchFailure extends RuntimeException {
        FetchFailure(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
