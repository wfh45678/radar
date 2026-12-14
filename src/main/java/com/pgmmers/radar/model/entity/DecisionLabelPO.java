package com.pgmmers.radar.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableField;

import java.util.Date;

/**
 * 决策标注（标签回流 lite，v7.4）：业务系统把最终处置真值推回 Radar，
 * 支撑规则/策略精准率、误杀率效果报表。唯一键 uk(scenario_guid, event_id)，
 * 重复推送 = 覆盖（latest wins）。DECISION_SUMMARY 决策快照使效果报表纯 SQL/内存可算，
 * ES 决策日志被保留期清理后标注数据仍完整可用。
 *
 * @since 7.4.0
 */
@TableName("engine_decision_label")
public class DecisionLabelPO {

    @TableId(type = IdType.AUTO)
    private Long id;

    private String scenarioGuid;
    private String eventId;
    private String reqId;
    /** FRAUD_CONFIRMED / FALSE_POSITIVE / INCONCLUSIVE */
    private String label;
    private String note;
    private String source;
    private Date labelTime;
    /** 决策快照 JSON（strategies risk/score、hitsDetail、referenceDate） */
    private String decisionSummary;

    @TableField("CREATE_TIME")
    private Date createTime;
    @TableField("UPDATE_TIME")
    private Date updateTime;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getScenarioGuid() { return scenarioGuid; }
    public void setScenarioGuid(String scenarioGuid) { this.scenarioGuid = scenarioGuid; }
    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getReqId() { return reqId; }
    public void setReqId(String reqId) { this.reqId = reqId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public String getSource() { return source; }
    public void setSource(String source) { this.source = source; }
    public Date getLabelTime() { return labelTime; }
    public void setLabelTime(Date labelTime) { this.labelTime = labelTime; }
    public String getDecisionSummary() { return decisionSummary; }
    public void setDecisionSummary(String decisionSummary) { this.decisionSummary = decisionSummary; }
    public Date getCreateTime() { return createTime; }
    public void setCreateTime(Date createTime) { this.createTime = createTime; }
    public Date getUpdateTime() { return updateTime; }
    public void setUpdateTime(Date updateTime) { this.updateTime = updateTime; }
}
