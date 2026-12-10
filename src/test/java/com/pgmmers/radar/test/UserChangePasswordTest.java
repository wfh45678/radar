package com.pgmmers.radar.test;

import com.pgmmers.radar.config.I18nConfig;
import com.pgmmers.radar.controller.admin.UserApiController;
import com.pgmmers.radar.interceptor.Context;
import com.pgmmers.radar.interceptor.ContextHolder;
import com.pgmmers.radar.interceptor.JsonWebTokenService;
import com.pgmmers.radar.model.vo.admin.UserVO;
import com.pgmmers.radar.service.admin.UserService;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.common.util.CryptUtils;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * 修改密码接口 L1：参数校验分支 / 原密码错误不落库 / 成功更新并拉黑当前 token。
 * v6.4 T3：msg 走 MessageSource，单测注入真实 bundle（非 mock，防 NPE）并固定中文 locale 断言。
 */
@ExtendWith(MockitoExtension.class)
class UserChangePasswordTest {

    @Mock
    private UserService userService;
    @Mock
    private ContextHolder contextHolder;
    @Mock
    private JsonWebTokenService tokenService;

    @InjectMocks
    private UserApiController controller;

    @BeforeEach
    void loginAs() {
        Context context = new Context();
        context.setUsername("tester");
        when(contextHolder.getContext()).thenReturn(context);
        // @InjectMocks 不覆盖无 @Mock 声明的字段；MessageSource 注入真实 bundle 并固定 locale
        ReflectionTestUtils.setField(controller, "messageSource", new I18nConfig().messageSource());
        LocaleContextHolder.setLocale(Locale.SIMPLIFIED_CHINESE);
    }

    @AfterEach
    void resetLocale() {
        LocaleContextHolder.resetLocaleContext();
    }

    private CommonResult call(String oldPwd, String newPwd, String verifyPwd) {
        Map<String, String> body = new HashMap<>();
        body.put("oldPasswd", oldPwd);
        body.put("newPasswd", newPwd);
        body.put("verifyPasswd", verifyPwd);
        return controller.changePassword(body);
    }

    @Test
    void rejectEmptyNewPassword() {
        CommonResult ret = call("old123", "", "");
        assertFalse(ret.isSuccess());
        assertTrue(ret.getMsg().contains("不能为空"));
        verify(userService, never()).updatePassword(anyString(), anyString());
    }

    @Test
    void rejectMismatchedVerify() {
        CommonResult ret = call("old123", "new456", "new789");
        assertFalse(ret.isSuccess());
        assertTrue(ret.getMsg().contains("不一致"));
        verify(userService, never()).updatePassword(anyString(), anyString());
    }

    @Test
    void rejectSameAsOld() {
        CommonResult ret = call("old123", "old123", "old123");
        assertFalse(ret.isSuccess());
        assertTrue(ret.getMsg().contains("相同"));
    }

    @Test
    void rejectWrongOldPassword() {
        when(userService.list(eq("tester"), anyString())).thenReturn(Optional.empty());
        CommonResult ret = call("wrongOld", "new456", "new456");
        assertFalse(ret.isSuccess());
        assertEquals("原密码错误", ret.getMsg());
        verify(userService, never()).updatePassword(anyString(), anyString());
    }

    @Test
    void successUpdatesAndBlacklistsToken() {
        UserVO user = new UserVO();
        user.setUserName("tester");
        when(userService.list(eq("tester"), anyString()))
                .thenReturn(Optional.of(List.of(user)));
        when(userService.updatePassword(eq("tester"), anyString())).thenReturn(1);
        when(contextHolder.getAttributeByType("x-auth-token", String.class)).thenReturn("token-x");

        CommonResult ret = call("old123", "new456", "new456");

        assertTrue(ret.isSuccess());
        String expected = CryptUtils.sha("new456", "tester").toUpperCase();
        verify(userService).updatePassword("tester", expected);
        verify(tokenService).addTokenBlacklist("token-x");
    }
}
