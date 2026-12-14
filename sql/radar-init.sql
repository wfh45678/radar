-- Radar v2.0.0 全量基线（schema + 种子数据）
-- 合并自：radar-init.sql（2019 基线）+ radar-1.0.6/1.0.7/1.0.8 增量，数据内容未变更。
-- 由 MySQL 8.0 真实迁移后导出，已回灌验证；charset 使用 utf8（mb3 别名），MySQL 5.7/8.0 均可导入。
-- 用途：docker-entrypoint-initdb.d 自动建库 / AbstractIntegrationTest 容器初始化 / 手工部署。

SET NAMES utf8mb4;

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `data_moble_info`
--

DROP TABLE IF EXISTS `data_moble_info`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `data_moble_info` (
  `ID` bigint NOT NULL AUTO_INCREMENT,
  `MOBILE` varchar(7) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '主键',
  `PROVINCE` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '省',
  `CITY` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '市',
  `SUPPLIER` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '卡信息',
  `REGION_CODE` varchar(4) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '区号',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `data_moble_info`
--

LOCK TABLES `data_moble_info` WRITE;
/*!40000 ALTER TABLE `data_moble_info` DISABLE KEYS */;
/*!40000 ALTER TABLE `data_moble_info` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_feature`
--

DROP TABLE IF EXISTS `engine_feature`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_feature` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `FEATURE_NAME` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '特征名（上下文引用键 features.<featureName>）',
  `TYPE` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '特征类型：ENRICH/AGGREGATE/DERIVED/RATIO/MODEL',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT '',
  `SCENARIO_ID` bigint NOT NULL COMMENT 'scenario id',
  `ORDER_NO` int DEFAULT NULL COMMENT '阶段内执行顺序（链式依赖按此排序）',
  `COMMENT` varchar(128) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '备注',
  `STATUS` int NOT NULL DEFAULT '1' COMMENT '状态：1=启用',
  `DEFINITION` mediumtext CHARACTER SET utf8 COLLATE utf8_unicode_ci COMMENT '类型化定义 JSON（结构随 TYPE）',
  `OUTPUT` mediumtext CHARACTER SET utf8 COLLATE utf8_unicode_ci COMMENT '多列输出列声明 [{column,title,type}]',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`),
  KEY `idx_feature_scenario` (`SCENARIO_ID`)
) ENGINE=InnoDB AUTO_INCREMENT=475 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_feature`
--

LOCK TABLES `engine_feature` WRITE;
/*!40000 ALTER TABLE `engine_feature` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_feature` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_strategy`
--

DROP TABLE IF EXISTS `engine_strategy`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_strategy` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `STRATEGY_NAME` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '名称',
  `TYPE` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT 'RULE_SET' COMMENT '策略类型：RULE_SET/SCORECARD/DECISION_TREE',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `SCENARIO_ID` bigint NOT NULL COMMENT 'scenario id',
  `COMMENT` varchar(128) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '注释',
  `BOTTOM` int NOT NULL DEFAULT '0' COMMENT '底部阀值',
  `MEDIAN` int NOT NULL DEFAULT '0' COMMENT '中间阀值',
  `HIGH` int NOT NULL DEFAULT '0' COMMENT '顶部阀值',
  `STATUS` int NOT NULL COMMENT '状态',
  `RULE_ORDER` varchar(256) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL,
  `DEFINITION` mediumtext CHARACTER SET utf8 COLLATE utf8_unicode_ci COMMENT '策略类型化定义（评分卡/决策树 JSON，规则集为空）',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=118 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Table structure for table `engine_strategy_history`
--

DROP TABLE IF EXISTS `engine_strategy_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_strategy_history` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `STRATEGY_ID` bigint NOT NULL COMMENT '策略ID',
  `OPERATOR` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '操作人',
  `TYPE` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '策略类型',
  `DEFINITION` mediumtext CHARACTER SET utf8 COLLATE utf8_unicode_ci COMMENT '保存时的定义快照',
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`),
  KEY `idx_strategy_history_sid` (`STRATEGY_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci COMMENT='策略定义变更历史（v4.0）';
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_strategy`
--

LOCK TABLES `engine_strategy` WRITE;
/*!40000 ALTER TABLE `engine_strategy` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_strategy` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_data_list_meta`
--

DROP TABLE IF EXISTS `engine_data_list_meta`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_data_list_meta` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `DATA_LIST_ID` bigint NOT NULL COMMENT '数据列表ID',
  `FIELD_NAME` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '字段名',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `SEQ_NUM` int NOT NULL COMMENT '字段序号',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=96 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_data_list_meta`
--

LOCK TABLES `engine_data_list_meta` WRITE;
/*!40000 ALTER TABLE `engine_data_list_meta` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_data_list_meta` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_data_list_records`
--

DROP TABLE IF EXISTS `engine_data_list_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_data_list_records` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `DATA_LIST_ID` bigint NOT NULL COMMENT '数据列表ID',
  `DATA_RECORD` varchar(255) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '数据记录',
  `DATA_REMARK` varchar(32) COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '数据备注',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=30910 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_data_list_records`
--

LOCK TABLES `engine_data_list_records` WRITE;
/*!40000 ALTER TABLE `engine_data_list_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_data_list_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_data_lists`
--

DROP TABLE IF EXISTS `engine_data_lists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_data_lists` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `NAME` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '列表名',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '列表名中文描叙',
  `SCENARIO_ID` bigint NOT NULL COMMENT '场景ID',
  `COMMENT` varchar(128) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '注释',
  `LIST_TYPE` varchar(11) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT 'BLACK' COMMENT '列表类型',
  `STATUS` int NOT NULL COMMENT '状态',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=86 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_data_lists`
--

LOCK TABLES `engine_data_lists` WRITE;
/*!40000 ALTER TABLE `engine_data_lists` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_data_lists` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_field`
--

DROP TABLE IF EXISTS `engine_field`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_field` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `SCENARIO_ID` bigint NOT NULL COMMENT 'SCENARIO ID',
  `FIELD_NAME` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '事件信息中的包含的字段',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `FIELD_TYPE` varchar(16) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '字段类型',
  `VALIDATE_TYPE` varchar(15) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '校验类型',
  `VALIDATE_ARGS` varchar(15) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '校验参数',
  `INDEXED` tinyint(1) DEFAULT '0' COMMENT '1 标识索引字段',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=705 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_field`
--

LOCK TABLES `engine_field` WRITE;
/*!40000 ALTER TABLE `engine_field` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_field` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_scenario`
--

DROP TABLE IF EXISTS `engine_scenario`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_scenario` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `GUID` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL,
  `SCENARIO_NAME` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '模型名称',
  `LABEL` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `ENTITY_NAME` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '事件中标识实体的主键',
  `ENTRY_NAME` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '事件主键',
  `REFERENCE_DATE` varchar(30) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '事件时间',
  `FIELD_VALIDATE` tinyint(1) NOT NULL DEFAULT '0',
  `CODE` varchar(60) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `TEMPLATE` tinyint(1) NOT NULL DEFAULT '0' COMMENT '1 标识模板',
  `DASHBOARD_URL` varchar(300) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL,
  `STATUS` int NOT NULL COMMENT '状态',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=225 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_scenario`
--

LOCK TABLES `engine_scenario` WRITE;
/*!40000 ALTER TABLE `engine_scenario` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_scenario` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_rule`
--

DROP TABLE IF EXISTS `engine_rule`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_rule` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `SCENARIO_ID` bigint NOT NULL COMMENT '场景ID',
  `STRATEGY_ID` bigint NOT NULL COMMENT '所属策略ID',
  `NAME` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '',
  `LABEL` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '' COMMENT '规则名称',
  `INIT_SCORE` int NOT NULL DEFAULT '0' COMMENT '初始分数',
  `BASE_NUM` int NOT NULL DEFAULT '0' COMMENT '基数',
  `OPERATOR` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '运算符',
  `FEATURE_NAME` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '抽象名称',
  `RATE` int NOT NULL DEFAULT '100' COMMENT '比例',
  `MAX` int NOT NULL DEFAULT '0' COMMENT '最大得分值',
  `STATUS` int NOT NULL COMMENT '状态',
  `RULE_DEFINITION` varchar(2048) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL,
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=388 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_rule`
--

LOCK TABLES `engine_rule` WRITE;
/*!40000 ALTER TABLE `engine_rule` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_rule` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `engine_rule_history`
--

DROP TABLE IF EXISTS `engine_rule_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_rule_history` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `RULE_ID` bigint NOT NULL COMMENT '场景ID',
  `USER_CODE` varchar(60) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL,
  `LABEL` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '' COMMENT '规则名称',
  `INIT_SCORE` int NOT NULL DEFAULT '0' COMMENT '初始分数',
  `BASE_NUM` int NOT NULL DEFAULT '0' COMMENT '基数',
  `OPERATOR` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '运算符',
  `FEATURE_NAME` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '抽象名称',
  `RATE` int NOT NULL DEFAULT '100' COMMENT '比例',
  `RULE_DEFINITION` varchar(2048) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `engine_rule_history`
--

LOCK TABLES `engine_rule_history` WRITE;
/*!40000 ALTER TABLE `engine_rule_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `engine_rule_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键',
  `USER_NAME` varchar(32) DEFAULT NULL,
  `PASSWD` varchar(64) DEFAULT NULL,
  `CODE` varchar(64) DEFAULT NULL,
  `STATUS` varchar(2) DEFAULT NULL,
  `VIP_LEVEL` int DEFAULT '1',
  `MOBILE` varchar(20) DEFAULT NULL,
  `EMAIL` varchar(32) DEFAULT NULL,
  `GITEE_ACCOUNT` varchar(32) DEFAULT NULL,
  `CREATE_TIME` datetime DEFAULT NULL,
  `UPDATE_TIME` datetime DEFAULT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'admin','223CE7B851123353479D85757FBBF4E320D1E251','pgmmer.top','1',1,NULL,NULL,NULL,'2019-07-24 18:10:11','2019-07-24 18:10:14'),(2,'test','B2478239CD7E68E8052398D8EB87D385BF962085','ting.pgmmer.top','1',1,NULL,NULL,NULL,'2019-07-24 18:15:30','2019-07-24 18:15:33');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;

--
-- Table structure for table `engine_plugin_registry` (v3.1 插件生命周期)
--

DROP TABLE IF EXISTS `engine_plugin_registry`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_plugin_registry` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `PLUGIN_KEY` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '插件 key',
  `SOURCE` varchar(16) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '来源：BUILTIN_V2/BUILTIN_V3/EXTERNAL',
  `JAR_FILE` varchar(128) CHARACTER SET utf8 COLLATE utf8_unicode_ci DEFAULT NULL COMMENT '外置插件 jar 文件名（内置为空）',
  `VERSION` varchar(32) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '' COMMENT '插件版本声明',
  `PROVIDER` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL DEFAULT '' COMMENT '提供方声明',
  `ENABLED` int NOT NULL DEFAULT 1 COMMENT '1=启用 0=禁用',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`),
  UNIQUE KEY `UK_PLUGIN_KEY` (`PLUGIN_KEY`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci COMMENT='插件注册表（v3.1 插件生命周期）';
/*!40101 SET @saved_cs_client     = @@character_set_client */;

--
-- Table structure for table `engine_ai_config` (v6.0 AI 风控助手基座，单行配置)
--

DROP TABLE IF EXISTS `engine_ai_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `engine_ai_config` (
  `ID` bigint NOT NULL AUTO_INCREMENT COMMENT '主键（单行配置）',
  `BASE_URL` varchar(255) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT 'OpenAI 兼容端点（如 https://api.deepseek.com/v1，不含 /chat/completions）',
  `API_KEY` varchar(512) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT 'API Key（AES-GCM 密文，密钥 RADAR_AI_SECRET 环境变量/radar.ai.secret 配置）',
  `MODEL` varchar(64) CHARACTER SET utf8 COLLATE utf8_unicode_ci NOT NULL COMMENT '模型名（如 deepseek-chat/qwen-plus/gpt-4o-mini）',
  `TIMEOUT_MS` int NOT NULL DEFAULT 60000 COMMENT '请求超时（毫秒）',
  `TEMPERATURE` decimal(3,2) NOT NULL DEFAULT 0.20 COMMENT '采样温度（默认 0.2）',
  `MAX_TOKENS` int NOT NULL DEFAULT 1024 COMMENT '输出上限（token）',
  `MASK_SENSITIVE` int NOT NULL DEFAULT 1 COMMENT '敏感值脱敏（1 开 0 关，默认开）',
  `REASONING` int NOT NULL DEFAULT 0 COMMENT '思考模式（1 开：payload 附 enable_thinking=true，供 DeepSeek-R1/Qwen-Thinking 等；默认关）',
  `STATUS` int NOT NULL DEFAULT 0 COMMENT '1=启用 0=停用（停用时全部 AI 按钮不渲染）',
  `CREATE_TIME` datetime NOT NULL,
  `UPDATE_TIME` datetime NOT NULL,
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COLLATE=utf8_unicode_ci COMMENT='AI 助手配置（v6.0 基座，BYOK 单行）';
/*!40101 SET @saved_cs_client     = @@character_set_client */;

/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-14  8:56:37
