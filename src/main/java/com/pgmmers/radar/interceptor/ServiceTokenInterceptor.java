package com.pgmmers.radar.interceptor;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.pgmmers.radar.service.common.CommonResult;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;

/**
 * 引擎公开端点可选服务令牌校验（v7.4 安全卫生）。
 *
 * <p>`sys.conf.service-token` 缺省空 = 关闭（兼容现状，引擎端点内网假设）；
 * 配置非空时对 upload / uploadInfo / getScore / syncStatus / syncLabel 校验请求头
 * {@code X-Service-Token}，不符返回结构化 401（CommonResult）。生产环境强烈建议开启。</p>
 *
 * @since 7.4.0
 */
@Component
public class ServiceTokenInterceptor implements HandlerInterceptor {

    private static final Logger logger = LoggerFactory.getLogger(ServiceTokenInterceptor.class);

    public static final String HEADER_NAME = "X-Service-Token";

    @Value("${sys.conf.service-token:}")
    private String serviceToken;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        if (serviceToken == null || serviceToken.isBlank()) {
            return true; // 未启用，行为与历史一致
        }
        String provided = request.getHeader(HEADER_NAME);
        if (serviceToken.equals(provided)) {
            return true;
        }
        logger.warn("service token rejected: uri={}, remote={}", request.getRequestURI(), request.getRemoteAddr());
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        CommonResult result = new CommonResult();
        result.setMsg("服务令牌缺失或不匹配（X-Service-Token）");
        response.getWriter().write(objectMapper.writeValueAsString(result));
        return false;
    }
}
