package com.pgmmers.radar.service.ai;

import com.pgmmers.radar.model.vo.ai.AiConfigVO;
import com.pgmmers.radar.service.cache.SubscribeHandle;

import java.util.List;

/**
 * AI 助手配置服务（v6.0 基座，单行 BYOK 配置）。
 *
 * @since 6.0.0
 */
public interface AiConfigService extends SubscribeHandle {

    /** 读取配置（apiKey 掩码形态，不回传明文）；未配置返回 null。 */
    AiConfigVO getConfig();

    /** 保存配置：plainApiKey 非空则更换密钥（AES-GCM 加密落库），空则保留原 key；保存后广播频道。 */
    void saveConfig(AiConfigVO config);

    /** AI 是否启用（存在配置且 STATUS=1）。 */
    boolean enabled();

    /**
     * 当前生效配置（apiKey 已解密为 plainApiKey），未配置或停用返回 null。
     * 供 AiChatService/控制器内部调用，绝不直接外返。
     */
    AiConfigVO activeConfig();

    /** 探活：1-token 请求返回延迟毫秒（写回 vo.latencyMs）；失败抛 IllegalStateException（可读原因）。 */
    AiConfigVO testConnection(AiConfigVO config);

    /**
     * 拉取端点模型列表（v7.0 本地化）：GET `{baseUrl}/models`，
     * 表单未重输 key 时回落已存明文；失败抛 IllegalStateException（可读原因）。
     */
    List<String> listModels(AiConfigVO config);
}
