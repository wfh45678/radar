package com.pgmmers.radar.controller.engine;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import java.util.Date;

/**
 * 标签回流请求（v7.4 标签回流 lite）：业务系统把最终处置真值推回 Radar。
 * 与 syncStatus 正交——syncStatus=聚合退出开关，syncLabel=结果真值（效果报表数据源）。
 *
 * @since 7.4.0
 */
public class SyncLabelRequest {

    /** 标签三枚举（效果报表口径依赖）。 */
    public static final String FRAUD_CONFIRMED = "FRAUD_CONFIRMED";
    public static final String FALSE_POSITIVE = "FALSE_POSITIVE";
    public static final String INCONCLUSIVE = "INCONCLUSIVE";

    @Schema(description = "场景 GUID")
    @NotBlank(message = "guid 不能为空")
    private String guid;

    @Schema(description = "事件唯一标识（场景 entryName 字段值）")
    @NotBlank(message = "eventId 不能为空")
    private String eventId;

    @Schema(description = "标签：FRAUD_CONFIRMED / FALSE_POSITIVE / INCONCLUSIVE")
    @NotBlank(message = "label 不能为空")
    @Pattern(regexp = "FRAUD_CONFIRMED|FALSE_POSITIVE|INCONCLUSIVE", message = "label 必须为 FRAUD_CONFIRMED / FALSE_POSITIVE / INCONCLUSIVE")
    private String label;

    @Schema(description = "备注")
    private String note;

    @Schema(description = "标注来源（业务系统标识）")
    private String source;

    @Schema(description = "标注时间（缺省取服务端写入时间）")
    private Date labelTime;

    public String getGuid() { return guid; }
    public void setGuid(String guid) { this.guid = guid; }
    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public Date getLabelTime() { return labelTime; }
    public void setLabelTime(Date labelTime) { this.labelTime = labelTime; }
}
