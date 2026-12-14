package com.pgmmers.radar.common.util;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * AI 配置 API Key 加解密（v6.0）：AES-256-GCM（随机 12 字节 IV + 128 位认证标签），
 * 密文形态 base64(iv + ciphertext)。密钥对任意长度口令做 SHA-256 归一为 32 字节——
 * 来源优先环境变量 RADAR_AI_SECRET，缺省回退 radar.ai.secret 配置
 * （生产环境请使用环境变量，见 operations.md AI 配置章节）。
 *
 * @since 6.0.0
 */
@Component
public class AiCryptoUtil {

    private static final String TRANSFORMATION = "AES/GCM/NoPadding";
    private static final int IV_LENGTH = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private static final Logger logger = LoggerFactory.getLogger(AiCryptoUtil.class);

    /** v6.x 历史弱默认密钥：v7.4 起不再静默使用，仅迁移开关显式开启时过渡。 */
    private static final String LEGACY_DEFAULT_SECRET = "radar-ai-default-secret";

    @Value("${radar.ai.secret:}")
    private String secret;

    /** 迁移开关：RADAR_AI_ALLOW_DEFAULT_KEY=true 时允许沿用历史弱默认密钥（醒目告警，仅限换钥过渡）。 */
    @Value("${radar.ai.allow-default-key:false}")
    private boolean allowDefaultKey;

    /**
     * v7.4 弱默认密钥收口：未配置密钥时启动即失败（历史行为是静默回退弱默认密钥，
     * 等于密钥公开）。存量过渡走 RADAR_AI_ALLOW_DEFAULT_KEY=true，正式密钥配置后应移除开关。
     */
    @PostConstruct
    void initSecret() {
        if (secret != null && !secret.isBlank()) {
            return;
        }
        if (allowDefaultKey) {
            logger.warn("RADAR_AI_ALLOW_DEFAULT_KEY=true：沿用历史弱默认密钥（密钥等同公开，仅限换钥过渡）。"
                    + "请尽快配置 RADAR_AI_SECRET 并重新保存 AI 配置，随后移除该开关。");
            secret = LEGACY_DEFAULT_SECRET;
            return;
        }
        throw new IllegalStateException(
                "AI 加密密钥未配置：请通过环境变量 RADAR_AI_SECRET 设置（v7.4 起不再静默使用内置弱默认密钥）。"
                        + "存量部署过渡：临时设置 RADAR_AI_ALLOW_DEFAULT_KEY=true 可沿用历史密钥（会打警告日志），"
                        + "配置正式密钥并重新保存 AI 配置后请移除该开关。详见 docs/operations.md AI 配置章节。");
    }

    /** 加密：明文 → base64(iv + ciphertext)。 */
    public String encrypt(String plainText) {
        try {
            byte[] iv = new byte[IV_LENGTH];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.ENCRYPT_MODE, deriveKey(), new GCMParameterSpec(TAG_BITS, iv));
            byte[] cipherText = cipher.doFinal(plainText.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[IV_LENGTH + cipherText.length];
            System.arraycopy(iv, 0, out, 0, IV_LENGTH);
            System.arraycopy(cipherText, 0, out, IV_LENGTH, cipherText.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (Exception e) {
            throw new IllegalStateException("AI 配置加密失败: " + e.getMessage(), e);
        }
    }

    /** 解密：base64(iv + ciphertext) → 明文（密文/密钥不符抛异常）。 */
    public String decrypt(String encoded) {
        try {
            byte[] data = Base64.getDecoder().decode(encoded);
            if (data.length <= IV_LENGTH) {
                throw new IllegalArgumentException("密文长度非法");
            }
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(Cipher.DECRYPT_MODE, deriveKey(),
                    new GCMParameterSpec(TAG_BITS, data, 0, IV_LENGTH));
            byte[] plain = cipher.doFinal(data, IV_LENGTH, data.length - IV_LENGTH);
            return new String(plain, StandardCharsets.UTF_8);
        } catch (Exception e) {
            throw new IllegalStateException("AI 配置解密失败（密钥是否变更？）: " + e.getMessage(), e);
        }
    }

    private SecretKeySpec deriveKey() throws Exception {
        byte[] key = MessageDigest.getInstance("SHA-256")
                .digest(secret.getBytes(StandardCharsets.UTF_8));
        return new SecretKeySpec(key, "AES");
    }
}
