/*
 * Copyright (c) 2019 WangFeiHu
 *  Radar is licensed under Mulan PSL v2.
 *  You can use this software according to the terms and conditions of the Mulan PSL v2.
 *  You may obtain a copy of Mulan PSL v2 at:
 *  http://license.coscl.org.cn/MulanPSL2
 *  THIS SOFTWARE IS PROVIDED ON AN "AS IS" BASIS, WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO NON-INFRINGEMENT, MERCHANTABILITY OR FIT FOR A PARTICULAR PURPOSE.
 *  See the Mulan PSL v2 for more details.
 */

package com.pgmmers.radar.controller.admin;


import com.pgmmers.radar.model.query.UserQuery;
import com.pgmmers.radar.interceptor.ContextHolder;
import com.pgmmers.radar.interceptor.JsonWebTokenService;
import com.pgmmers.radar.interceptor.TokenBody;
import com.pgmmers.radar.service.admin.UserService;
import com.pgmmers.radar.service.cache.CacheService;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.common.util.CryptUtils;
import com.pgmmers.radar.model.vo.admin.UserVO;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/services/v1")
@Tag(name = "用户登录相关API", description = "用户登录相关操作接口")
public class UserApiController {

    private static final Logger logger = LoggerFactory.getLogger(UserApiController.class);

    @Autowired
    private UserService userService;

    @Autowired
    ContextHolder contextHolder;

    @Autowired
    private JsonWebTokenService tokenService;

    @Autowired
    private CacheService cacheService;

    @Autowired
    private MessageSource messageSource;

    /** 管理端消息（v6.4 T3）：Locale 由 X-Lang 请求头解析（I18nConfig），缺省中文。 */
    private String msg(String key, Object... args) {
        return messageSource.getMessage(key, args, LocaleContextHolder.getLocale());
    }

    /**
     * 验证码开关（v3.3 E2E/演示环境支持）：false 时登录/注册跳过验证码校验（传任意非空值即可）。
     * 生产环境保持默认 true；E2E 与本地演示可通过 SYSCONF_CAPTCHAENABLED=false 关闭。
     */
    @org.springframework.beans.factory.annotation.Value("${sys.conf.captcha-enabled:true}")
    private boolean captchaEnabled;

    @jakarta.annotation.PostConstruct
    void logCaptchaSwitch() {
        org.slf4j.LoggerFactory.getLogger(UserApiController.class)
                .info("captcha switch resolved: sys.conf.captcha-enabled={}", captchaEnabled);
    }

    @PostMapping("/user/login")
    public CommonResult login(String loginName, String passwd, String captcha) {
        CommonResult ret = new CommonResult();
        ret.setSuccess(false);
        String checkResult = checkParam(loginName, passwd, passwd, captcha);
        if(!StringUtils.isEmpty(checkResult)){
            ret.setMsg(checkResult);
            return ret;
        }

        String encrypt = CryptUtils.sha(passwd, loginName).toUpperCase();
        logger.info("passwd sha:{}" , encrypt);
        UserQuery userQuery = new UserQuery();
        userQuery.setUserName(loginName);
        userQuery.setPasswd(encrypt);
        Optional<List<UserVO>> list = userService.list(loginName, encrypt);
        if (list.isPresent()) {
            List<UserVO> users = list.get();
            if(users.size() > 0) {
                String token = tokenService.createToken(new TokenBody(users.get(0).getUserName(), users.get(0).getUserName(), "",
                        2 * 3600, new HashMap<String, Object>(){
                    {
                        put("code", users.get(0).getCode());
                    }
                }));
                ret.getData().put("x-auth-token", token);
                ret.setSuccess(true);
                userService.updateLastLoginTime(users.get(0));
            } else {
                ret.setMsg(msg("admin.login.wrongCredentials"));
            }

        } else {
            ret.setMsg(msg("admin.login.wrongCredentials"));
        }

        return ret;
    }

    @GetMapping("/user/logout")
	public CommonResult logout(HttpServletRequest request) {
		CommonResult ret = new CommonResult();
        String accessToken = contextHolder.getAttributeByType("x-auth-token", String.class);
        tokenService.addTokenBlacklist(accessToken);
        ret.setSuccess(true);
        return ret;
	}

    /**
     * 修改密码（登录用户本人）：校验原密码后更新；成功即拉黑当前 token，强制重新登录。
     */
    @PostMapping("/user/changePassword")
    public CommonResult changePassword(@org.springframework.web.bind.annotation.RequestBody java.util.Map<String, String> body) {
        CommonResult ret = new CommonResult();
        ret.setSuccess(false);
        String userName = contextHolder.getContext() != null ? contextHolder.getContext().getUsername() : null;
        if (StringUtils.isEmpty(userName)) {
            ret.setMsg(msg("admin.login.sessionExpired"));
            return ret;
        }
        String oldPasswd = body.get("oldPasswd");
        String newPasswd = body.get("newPasswd");
        String verifyPasswd = body.get("verifyPasswd");
        if (StringUtils.isEmpty(oldPasswd) || StringUtils.isEmpty(newPasswd)) {
            ret.setMsg(msg("admin.changePwd.empty"));
            return ret;
        }
        if (!newPasswd.equals(verifyPasswd)) {
            ret.setMsg(msg("admin.changePwd.mismatch"));
            return ret;
        }
        if (newPasswd.equals(oldPasswd)) {
            ret.setMsg(msg("admin.changePwd.sameAsOld"));
            return ret;
        }
        String oldEncrypt = CryptUtils.sha(oldPasswd, userName).toUpperCase();
        Optional<List<UserVO>> matched = userService.list(userName, oldEncrypt);
        if (!matched.isPresent() || matched.get().isEmpty()) {
            ret.setMsg(msg("admin.changePwd.oldWrong"));
            return ret;
        }
        String newEncrypt = CryptUtils.sha(newPasswd, userName).toUpperCase();
        Integer updated = userService.updatePassword(userName, newEncrypt);
        if (updated == null || updated < 1) {
            ret.setMsg(msg("admin.changePwd.failed"));
            return ret;
        }
        // 改密后当前 token 立即失效,各端需重新登录
        String accessToken = contextHolder.getAttributeByType("x-auth-token", String.class);
        tokenService.addTokenBlacklist(accessToken);
        ret.setSuccess(true);
        ret.setMsg(msg("admin.changePwd.success"));
        return ret;
    }

    /**
     * 注册接口
     * @param
     * @return
     * @author xushuai
     */
    @PostMapping("/user/regist")
    public CommonResult regist(String loginName, String passwd, String verifyPasswd, String captcha, String giteeAccount) {
        CommonResult result = new CommonResult();

        String checkResult = checkParam(loginName, passwd, verifyPasswd, captcha);
        if(!StringUtils.isEmpty(checkResult)){
            result.setMsg(checkResult);
            return result;
        }

        // 校验账号的唯一性
        UserQuery userQuery = new UserQuery();
        userQuery.setUserName(loginName);
        CommonResult userResult = userService.query(userQuery);
        if (userResult.isSuccess()) {
            result.setMsg(msg("admin.register.exists"));
            return result;
        }
        String encrypt = CryptUtils.sha(passwd, loginName).toUpperCase();
        UserVO userVO = new UserVO();
        userVO.setUserName(loginName);
        userVO.setPasswd(encrypt);
        userVO.setStatus("1");
        userVO.setVipLevel(1);
        userVO.setGiteeAccount(giteeAccount);
        userVO.setCode(loginName);
        userVO.setCreateTime(new Date());
        userVO.setUpdateTime(new Date());
        Integer integer = userService.insert(userVO);
        if (integer < 1) {
            result.setMsg(msg("admin.register.failed"));
            return result;
        }
        result.setSuccess(true);
        result.setMsg(msg("admin.register.success"));
        return result;
    }

    private String checkParam(String loginName, String passwd, String verifyPasswd, String captcha){
        if(StringUtils.isEmpty(loginName)){
            return msg("admin.login.emptyLoginName");
        }
        if(StringUtils.isEmpty(passwd)){
            return msg("admin.login.emptyPasswd");
        }
        if (captchaEnabled) {
            if(StringUtils.isEmpty(captcha)){
                return msg("admin.login.emptyCaptcha");
            }
            boolean validateCaptcha = cacheService.validateCaptcha(captcha);
            if (!validateCaptcha ) {
                return msg("admin.login.captchaInvalid");
            }
        }
        if(!passwd.equals(verifyPasswd)){
            return msg("admin.changePwd.mismatch");
        }
        return "";
    }
}
