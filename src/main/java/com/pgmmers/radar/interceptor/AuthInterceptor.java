package com.pgmmers.radar.interceptor;


import com.alibaba.fastjson2.JSON;
import com.pgmmers.radar.service.common.CommonResult;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.ModelAndView;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.HashMap;
import java.util.Map;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

/**
 * JWT 鉴权拦截器：仅拦截管理端受保护接口（注册见 {@link InterceptorConfig}）。
 * @author feihu.wang
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    @Autowired
    private MessageSource messageSource;

    /** 管理端消息（v6.4 T3）：Locale 由 X-Lang 请求头解析（I18nConfig），缺省中文。 */
    private String msg(String key, Object... args) {
        return messageSource.getMessage(key, args, LocaleContextHolder.getLocale());
    }


    private static final Logger logger = LoggerFactory.getLogger(AuthInterceptor.class);

    @Autowired
    private ContextHolder contextHolder;

    @Autowired
    private JsonWebTokenService tokenService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler)
            throws Exception {
        // 静态资源等非控制器处理器直接放行（v5.0 修复：强转 HandlerMethod 对 ResourceHttpRequestHandler 崩溃）
        if (!(handler instanceof HandlerMethod)) {
            return true;
        }
        HandlerMethod method = (HandlerMethod) handler;
        logger.info("Interceptor preHandle, {}", method.getMethod().getName());
        String uri = request.getRequestURI();
        logger.info("uri:{}", uri);
        CommonResult result = new CommonResult();
        Map<String, Object> additionalProperties = new HashMap<>();
        Context context = new Context();
        String accessToken = request.getHeader("x-auth-token");
        if(StringUtils.isEmpty(accessToken)) {
            accessToken = request.getParameter("x-auth-token");
        }
        if (StringUtils.isEmpty(accessToken)) {
            result.setCode("601");
            result.setMsg(msg("admin.auth.noToken"));
            response.setCharacterEncoding("UTF-8");
            response.setContentType("application/json; charset=utf-8");
            response.getWriter().write(JSON.toJSONString(result));
            return false;
        }
        if (tokenService.existsTokenBlacklist(accessToken)) {
            result.setCode("602");
            result.setMsg(msg("admin.auth.tokenExpired"));
            response.setCharacterEncoding("UTF-8");
            response.setContentType("application/json; charset=utf-8");
            response.getWriter().write(JSON.toJSONString(result));
            return false;
        }
        try {
            TokenBody tokenBody = tokenService.validateToken(accessToken);
            context.setUsername(tokenBody.getSubject());
            context.setDisplayName(tokenBody.getDisplayName());
            context.setOperationName("");
            context.setCode((String)tokenBody.getAdditionalProperties().get("code"));
            additionalProperties.put("x-auth-token", accessToken);
            context.setAttributes(additionalProperties);
            contextHolder.putContext(context);
            // 滑动续期：剩余寿命 < 30min 时重签新 token 写响应头，前端静默替换；旧 token 自然过期
            String renewed = tokenService.renewTokenIfNearExpiry(accessToken);
            if (renewed != null) {
                response.setHeader("x-auth-token", renewed);
            }
        } catch (Exception e) {
            logger.error("token 解析失败", e);
            result.setCode("603");
            result.setMsg(msg("admin.auth.tokenInvalid"));
            response.setCharacterEncoding("UTF-8");
            response.setContentType("application/json; charset=utf-8");
            response.getWriter().write(JSON.toJSONString(result));
            return false;
        }
        return true;
    }


    @Override
    public void postHandle(HttpServletRequest request, HttpServletResponse response, Object handler,
                           ModelAndView modelAndView) throws Exception {

        HandlerMethod method = (HandlerMethod) handler;
        logger.info("HandlerInterceptor postHandle, {}", method.getMethod().getName());

    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex)
            throws Exception {
        contextHolder.clearContext();
        if (handler instanceof HandlerMethod) {
            logger.info("HandlerInterceptor afterCompletion, {}", ((HandlerMethod) handler).getMethod().getName());
        }
    }

}
