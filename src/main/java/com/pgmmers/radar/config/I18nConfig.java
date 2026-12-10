package com.pgmmers.radar.config;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.MessageSource;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.web.servlet.LocaleResolver;

import java.util.Locale;

/**
 * 管理端消息国际化（v6.4 T3，plan-v6.4）：
 * - Locale 由前端请求头 X-Lang 显式传递（不走 Accept-Language），缺省/非法值一律中文；
 * - messages.properties（中文基底，缺省）+ messages_en.properties（英文）；
 * - 语言状态与前端 localStorage radar-lang 严格一致，前端 FetchUtil 统一附带 X-Lang。
 */
@Configuration
public class I18nConfig {

    public static final String LANG_HEADER = "X-Lang";

    @Bean
    public MessageSource messageSource() {
        ResourceBundleMessageSource messageSource = new ResourceBundleMessageSource();
        messageSource.setBasename("messages");
        messageSource.setDefaultEncoding("UTF-8");
        // 不跟随系统语言：无 X-Lang 头时恒回中文基底，避免部署机 locale 干扰
        messageSource.setFallbackToSystemLocale(false);
        return messageSource;
    }

    @Bean
    public LocaleResolver localeResolver() {
        return new HeaderLocaleResolver();
    }

    /** X-Lang 请求头解析：仅认 en，其余（缺省/非法值）一律中文。 */
    public static class HeaderLocaleResolver implements LocaleResolver {
        @Override
        public Locale resolveLocale(HttpServletRequest request) {
            String lang = request.getHeader(LANG_HEADER);
            if (lang != null && "en".equalsIgnoreCase(lang.trim())) {
                return Locale.ENGLISH;
            }
            return Locale.SIMPLIFIED_CHINESE;
        }

        @Override
        public void setLocale(HttpServletRequest request, HttpServletResponse response, Locale locale) {
            // 语言由请求头逐请求显式传递，无 cookie/session 态，不支持服务端改写
        }
    }
}
