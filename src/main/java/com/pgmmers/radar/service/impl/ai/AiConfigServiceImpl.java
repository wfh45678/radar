package com.pgmmers.radar.service.impl.ai;

import com.alibaba.fastjson2.JSON;
import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.pgmmers.radar.common.util.AiCryptoUtil;
import com.pgmmers.radar.mapper.AiConfigMapper;
import com.pgmmers.radar.model.entity.AiConfigPO;
import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.service.ai.AiConfigService;
import com.pgmmers.radar.service.ai.client.AiErrorTranslator;
import com.pgmmers.radar.service.ai.client.OpenAiCompatClient;
import com.pgmmers.radar.service.cache.CacheService;
import jakarta.annotation.PostConstruct;
import java.util.Date;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.context.MessageSource;
import org.springframework.context.i18n.LocaleContextHolder;

/**
 * AI 助手配置服务实现（v6.0 基座）：单行配置 + AES-GCM 密钥加密 +
 * Redis 频道 `radar_channel_aiconfig` 广播（多副本内存缓存失效）。
 *
 * @since 6.0.0
 */
@Service
public class AiConfigServiceImpl implements AiConfigService {

    @Autowired
    private MessageSource messageSource;


    private static final Logger logger = LoggerFactory.getLogger(AiConfigServiceImpl.class);

    @Autowired
    private AiConfigMapper aiConfigMapper;

    @Autowired
    private AiCryptoUtil aiCryptoUtil;

    @Autowired
    private CacheService cacheService;

    @Autowired
    private OpenAiCompatClient client;

    /** 进程内缓存（apiKey 已解密），频道消息/本地保存时失效。 */
    private volatile AiConfigVO cached;

    @PostConstruct
    public void init() {
        cacheService.subscribeAiConfig(this);
    }

    @Override
    public void onMessage(String channel, String message) {
        // 任一副本保存配置 → 广播 → 各副本失效内存缓存（下次调用重读库）
        logger.info("ai config channel message received, evict cache");
        cached = null;
    }

    @Override
    public AiConfigVO getConfig() {
        AiConfigPO po = selectOne();
        if (po == null) {
            return null;
        }
        AiConfigVO vo = toVo(po);
        vo.setApiKey(maskKey(po.getApiKey()));
        return vo;
    }

    @Override
    public void saveConfig(AiConfigVO config) {
        AiConfigPO po = selectOne();
        Date now = new Date();
        boolean created = false;
        if (po == null) {
            po = new AiConfigPO();
            po.setCreateTime(now);
            created = true;
        }
        po.setBaseUrl(config.getBaseUrl().trim());
        po.setModel(config.getModel().trim());
        po.setTimeoutMs(config.getTimeoutMs() == null ? 60000 : config.getTimeoutMs());
        po.setTemperature(config.getTemperature() == null
                ? new java.math.BigDecimal("0.20")
                : java.math.BigDecimal.valueOf(config.getTemperature()));
        po.setMaxTokens(config.getMaxTokens() == null ? 1024 : config.getMaxTokens());
        po.setMaskSensitive(config.getMaskSensitive() == null ? 1 : config.getMaskSensitive());
        po.setReasoning(config.getReasoning() == null ? 0 : config.getReasoning());
        po.setStatus(config.getStatus() == null ? 0 : config.getStatus());
        po.setUpdateTime(now);
        if (config.getPlainApiKey() != null && !config.getPlainApiKey().isBlank()) {
            po.setApiKey(aiCryptoUtil.encrypt(config.getPlainApiKey().trim()));
        } else if (created) {
            throw new IllegalArgumentException("首次配置必须填写 API Key");
        }
        if (created) {
            aiConfigMapper.insert(po);
        } else {
            aiConfigMapper.updateById(po);
        }
        cached = null;
        // 广播多副本失效（掩码形态即可，消费方只做 evict）
        cacheService.publishAiConfig(getConfig());
    }

    @Override
    public boolean enabled() {
        AiConfigVO vo = cachedConfig();
        return vo != null && vo.getStatus() != null && vo.getStatus() == 1;
    }

    @Override
    public AiConfigVO activeConfig() {
        AiConfigVO vo = cachedConfig();
        return vo != null && vo.getStatus() != null && vo.getStatus() == 1 ? vo : null;
    }

    @Override
    public AiConfigVO testConnection(AiConfigVO config) {
        prepareKey(config);
        long latency;
        try {
            latency = client.probe(config);
        } catch (Exception e) {
            // 失败原因可读化（v7.0 本地化）：分类翻译，不让裸异常冒到界面
            throw new IllegalStateException(readable(e), e);
        }
        config.setLatencyMs(latency);
        config.setTestMessage(messageSource.getMessage("admin.ai.test.success",
                new Object[]{config.getModel(), latency}, LocaleContextHolder.getLocale()));
        return config;
    }

    @Override
    public List<String> listModels(AiConfigVO config) {
        prepareKey(config);
        try {
            List<String> models = client.listModels(config);
            logger.info("ai models fetched, count={}", models.size());
            return models;
        } catch (Exception e) {
            throw new IllegalStateException(readable(e), e);
        }
    }

    // ===== 内部 =====

    /**
     * 表单未重输 key 时用已存的明文（掩码判定：含 * 且长度 ≤ 12 视为掩码占位）；
     * 本地模型（Ollama 等）无鉴权场景允许 key 为空。
     */
    private void prepareKey(AiConfigVO config) {
        if (config.getPlainApiKey() == null || config.getPlainApiKey().isBlank()
                || isMasked(config.getApiKey())) {
            AiConfigPO po = selectOne();
            if (po != null) {
                config.setPlainApiKey(aiCryptoUtil.decrypt(po.getApiKey()));
            }
        }
    }

    /** 端点异常 → 本地化可读原因（AiErrorTranslator 分类 + messages 资源）。 */
    private String readable(Exception e) {
        String key = switch (AiErrorTranslator.classify(e)) {
            case CONNECT -> "admin.ai.err.connect";
            case TIMEOUT -> "admin.ai.err.timeout";
            case AUTH -> "admin.ai.err.auth";
            case NOT_FOUND -> "admin.ai.err.notFound";
            case HTTP -> "admin.ai.err.http";
            case OTHER -> "admin.ai.err.other";
        };
        // HTTP/OTHER 文案带 {0}=原始消息占位；其余 key 无占位符时 MessageSource 忽略多余参数
        return messageSource.getMessage(key, new Object[]{e.getMessage()},
                e.getMessage(), LocaleContextHolder.getLocale());
    }

    /** 内存缓存（解密形态），未配置返回 null。 */
    private AiConfigVO cachedConfig() {
        AiConfigVO vo = cached;
        if (vo == null) {
            AiConfigPO po = selectOne();
            if (po == null) {
                return null;
            }
            vo = toVo(po);
            vo.setPlainApiKey(aiCryptoUtil.decrypt(po.getApiKey()));
            cached = vo;
        }
        return vo;
    }

    private AiConfigPO selectOne() {
        List<AiConfigPO> list = aiConfigMapper.selectList(
                new LambdaQueryWrapper<AiConfigPO>().last("LIMIT 1"));
        return list.isEmpty() ? null : list.get(0);
    }

    private AiConfigVO toVo(AiConfigPO po) {
        AiConfigVO vo = new AiConfigVO();
        vo.setId(po.getId());
        vo.setBaseUrl(po.getBaseUrl());
        vo.setModel(po.getModel());
        vo.setTimeoutMs(po.getTimeoutMs());
        vo.setTemperature(po.getTemperature() == null ? 0.2 : po.getTemperature().doubleValue());
        vo.setMaxTokens(po.getMaxTokens());
        vo.setMaskSensitive(po.getMaskSensitive());
        vo.setReasoning(po.getReasoning());
        vo.setStatus(po.getStatus());
        return vo;
    }

    private boolean isMasked(String apiKey) {
        return apiKey != null && apiKey.contains("*") && !apiKey.contains(" ");
    }

    private String maskKey(String cipherText) {
        try {
            String plain = aiCryptoUtil.decrypt(cipherText);
            if (plain.length() <= 8) {
                return "sk-****";
            }
            return plain.substring(0, 3) + "****" + plain.substring(plain.length() - 4);
        } catch (Exception e) {
            // 密钥变更后历史密文不可解：掩码降级展示（v6.4 T3 文案随 X-Lang）
            return messageSource.getMessage("admin.ai.keyMaskMismatch", null, LocaleContextHolder.getLocale());
        }
    }
}
