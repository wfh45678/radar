package com.pgmmers.radar.interceptor;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * 接口验证,session 过期验证。
 * 单体融合后：JWT 拦截器仍只作用于管理端 /services/**，
 * 其中引擎端事件接口与管理端免登录接口通过排除路径放行。
 */
@Configuration
public class InterceptorConfig implements WebMvcConfigurer {

    @Autowired
    private AuthInterceptor authInterceptor;

    @Autowired
    private ServiceTokenInterceptor serviceTokenInterceptor;

    // 注册拦截器
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // 服务令牌（v7.4）：引擎端公开端点可选校验，置于 JWT 拦截器之前（这些路径已从 JWT 排除）
        registry.addInterceptor(serviceTokenInterceptor)
                .addPathPatterns(
                        "/services/v1/upload",
                        "/services/v1/uploadInfo",
                        "/services/v1/getScore",
                        "/services/v1/syncStatus",
                        "/services/v1/syncLabel");
        registry.addInterceptor(authInterceptor)
                .addPathPatterns("/services/**")
                .excludePathPatterns(
                        // 引擎端公开接口（事件接入）
                        "/services/v1/upload",
                        "/services/v1/uploadInfo",
                        "/services/v1/getScore",
                        "/services/v1/syncStatus",
                        // v7.4 标签回流（公开端点，ServiceTokenInterceptor 已覆盖可选校验）
                        "/services/v1/syncLabel",
                        // 管理端免登录接口
                        "/services/v1/user/login",
                        "/services/v1/user/regist",
                        "/services/v1/common/**");
    }

}
