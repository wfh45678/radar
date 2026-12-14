-- v7.4.0：标签回流 lite（engine_decision_label）+ 场景级决策降级策略（engine_scenario.DEGRADE_POLICY）

CREATE TABLE `engine_decision_label` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `SCENARIO_GUID` varchar(64) NOT NULL COMMENT '场景 GUID（与 ES 决策日志索引名同源小写）',
  `EVENT_ID` varchar(64) NOT NULL COMMENT '事件唯一标识（fields.<entryName>）',
  `REQ_ID` varchar(64) DEFAULT NULL COMMENT '关联决策流水号（快照检索用）',
  `LABEL` varchar(32) NOT NULL COMMENT '标签：FRAUD_CONFIRMED 欺诈确认 / FALSE_POSITIVE 误报误杀 / INCONCLUSIVE 无法确认',
  `NOTE` varchar(512) DEFAULT NULL COMMENT '备注',
  `SOURCE` varchar(64) DEFAULT NULL COMMENT '标注来源（业务系统标识）',
  `LABEL_TIME` datetime DEFAULT NULL COMMENT '标注时间（缺省取写入时间）',
  `DECISION_SUMMARY` json DEFAULT NULL COMMENT '决策快照（strategies risk/score、hitsDetail、referenceDate）——效果报表纯 SQL 可算，ES 决策日志清理后数据仍完整',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`),
  UNIQUE KEY `uk_decision_label` (`SCENARIO_GUID`,`EVENT_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='决策标注（标签回流 lite，v7.4）';

ALTER TABLE `engine_scenario`
  ADD COLUMN `DEGRADE_POLICY` varchar(16) NOT NULL DEFAULT 'FAIL_CLOSED'
  COMMENT '决策降级策略：FAIL_CLOSED 失败即拒（缺省，与历史行为一致）/ FAIL_OPEN 失败放行（degraded 标记，漏放风险自担）';
