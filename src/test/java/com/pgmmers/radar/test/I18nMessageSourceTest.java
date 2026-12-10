package com.pgmmers.radar.test;

import com.pgmmers.radar.config.I18nConfig;
import org.junit.jupiter.api.Test;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

import java.util.Locale;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * 管理端消息国际化 L1（v6.4 T3）：
 * - messages.properties / messages_en.properties 双语装载；
 * - 关键 key 双语断言（登录/改密/导入/插件）；
 * - 带参占位符 {0} 展开；
 * - 缺 key 时 ResourceBundleMessageSource 默认抛 NoSuchMessageException（防 key 笔误静默裸奔）。
 */
class I18nMessageSourceTest {

    private final MessageSource messageSource = new I18nConfig().messageSource();

    private String msg(String key, Locale locale, Object... args) {
        return messageSource.getMessage(key, args, locale);
    }

    @Test
    void loadsChineseBaseAndEnglishBundle() {
        assertEquals("用户名和密码错误！", msg("admin.login.wrongCredentials", Locale.SIMPLIFIED_CHINESE));
        assertEquals("Wrong username or password!", msg("admin.login.wrongCredentials", Locale.ENGLISH));
        assertEquals("无导入数据!", msg("admin.import.noData", Locale.SIMPLIFIED_CHINESE));
        assertEquals("No data to import!", msg("admin.import.noData", Locale.ENGLISH));
        assertEquals("重载完成", msg("admin.plugin.reloadDone", Locale.SIMPLIFIED_CHINESE));
        assertEquals("Reload completed", msg("admin.plugin.reloadDone", Locale.ENGLISH));
    }

    @Test
    void expandsPositionalArgs() {
        String zh = msg("admin.import.maxRows", Locale.SIMPLIFIED_CHINESE, "1000");
        assertEquals("最大导入不能超过1000条", zh);
        String en = msg("admin.plugin.jarTooLarge", Locale.ENGLISH, 50, "a.jar");
        assertEquals("jar exceeds the size limit of 50MB: a.jar", en);
    }

    @Test
    void chineseIsDefaultBundleForUnknownLocale() {
        // fallbackToSystemLocale=false：任意非 en locale（含非法值解析产物）回中文基底
        assertEquals("查询失败", msg("admin.event.queryFailed", Locale.FRENCH));
        assertEquals("查询失败", msg("admin.event.queryFailed", Locale.CHINESE));
    }

    @Test
    void zhAndEnValuesDifferForAllCoreKeys() {
        String[] keys = {
                "admin.auth.noToken", "admin.auth.tokenExpired", "admin.auth.tokenInvalid",
                "admin.login.wrongCredentials", "admin.login.sessionExpired", "admin.login.emptyLoginName",
                "admin.login.emptyPasswd", "admin.login.emptyCaptcha", "admin.login.captchaInvalid",
                "admin.changePwd.empty", "admin.changePwd.mismatch", "admin.changePwd.sameAsOld",
                "admin.changePwd.oldWrong", "admin.changePwd.failed", "admin.changePwd.success",
                "admin.register.exists", "admin.register.failed", "admin.register.success",
                "admin.import.badFormat", "admin.import.noData", "admin.import.success", "admin.import.maxRows",
                "admin.scenario.vipRequired", "admin.scenario.pleaseLabel", "admin.scenario.nameDuplicate",
                "admin.scenario.notFound", "admin.scenario.sysTemplateProtected", "admin.scenario.pleaseConfigFields",
                "admin.scenario.rebuildFailed", "admin.scenario.templateLoadFailed", "admin.scenario.templateCreateFailed",
                "admin.scenario.importFailed", "admin.common.error",
                "admin.field.nameExists", "admin.field.modelRequiredProtected",
                "admin.feature.nameExists", "admin.rule.timeFormatError",
                "admin.plugin.reloadDone", "admin.plugin.uploadSuccess", "admin.plugin.uploadRestartRequired",
                "admin.plugin.uploadHotReloaded", "admin.plugin.enabled", "admin.plugin.disabled",
                "admin.plugin.deleteRestartRequired", "admin.plugin.deleteReloaded",
                "admin.plugin.jarOnly", "admin.plugin.jarNameInvalid", "admin.plugin.jarTooLarge",
                "admin.plugin.dirNotWritable", "admin.plugin.noSpi", "admin.plugin.keyClashBuiltin",
                "admin.plugin.keyClashUploaded", "admin.plugin.jarLocked",
                "admin.ai.keyMaskMismatch",
                "admin.event.queryFailed"
        };
        for (String key : keys) {
            String zh = msg(key, Locale.SIMPLIFIED_CHINESE);
            String en = msg(key, Locale.ENGLISH);
            assertNotEquals(zh, en, "zh/en values must differ for " + key);
        }
    }

    @Test
    void missingKeyThrowsInsteadOfSilentBareKey() {
        // ResourceBundleMessageSource 默认 useCodeAsDefaultMessage=false：key 笔误直接暴露，不静默把 key 当文案返回
        assertThrows(Exception.class,
                () -> msg("admin.definitely.not.a.key", Locale.SIMPLIFIED_CHINESE));
    }

    @Test
    void headerLocaleResolverParsesXLang() {
        I18nConfig.HeaderLocaleResolver resolver = new I18nConfig.HeaderLocaleResolver();
        org.springframework.mock.web.MockHttpServletRequest zhReq = new org.springframework.mock.web.MockHttpServletRequest();
        zhReq.addHeader(I18nConfig.LANG_HEADER, "zh");
        assertEquals(Locale.SIMPLIFIED_CHINESE, resolver.resolveLocale(zhReq));

        org.springframework.mock.web.MockHttpServletRequest enReq = new org.springframework.mock.web.MockHttpServletRequest();
        enReq.addHeader(I18nConfig.LANG_HEADER, "EN ");
        assertEquals(Locale.ENGLISH, resolver.resolveLocale(enReq));

        org.springframework.mock.web.MockHttpServletRequest noneReq = new org.springframework.mock.web.MockHttpServletRequest();
        assertEquals(Locale.SIMPLIFIED_CHINESE, resolver.resolveLocale(noneReq));

        org.springframework.mock.web.MockHttpServletRequest junkReq = new org.springframework.mock.web.MockHttpServletRequest();
        junkReq.addHeader(I18nConfig.LANG_HEADER, "fr");
        assertEquals(Locale.SIMPLIFIED_CHINESE, resolver.resolveLocale(junkReq));
    }
}
