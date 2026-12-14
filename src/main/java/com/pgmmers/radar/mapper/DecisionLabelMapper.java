package com.pgmmers.radar.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.pgmmers.radar.model.entity.DecisionLabelPO;
import org.apache.ibatis.annotations.Mapper;

/**
 * 决策标注 Mapper（标签回流 lite，v7.4）。
 *
 * @since 7.4.0
 */
@Mapper
public interface DecisionLabelMapper extends BaseMapper<DecisionLabelPO> {
}
