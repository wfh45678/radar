package com.pgmmers.radar.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.pgmmers.radar.model.entity.AiConfigPO;
import org.apache.ibatis.annotations.Mapper;

/**
 * AI 助手配置 Mapper（v6.0 基座，单行配置）。
 *
 * @since 6.0.0
 */
@Mapper
public interface AiConfigMapper extends BaseMapper<AiConfigPO> {
}
