# Flyway 迁移目录（v7.4 起接管 MySQL schema 增量）

## 版本纪律

- **全量基线**：`sql/radar-init.sql`（schema + 种子，compose / Testcontainers 的 initdb 导入）——**不是** Flyway 迁移，不要把全量基线放进来
- **本目录**：只放「基线之后」的版本化增量，命名 `V<产品版本>__<描述>.sql`（如 `V7.4.0__decision_label_and_degrade_policy.sql`），与 CHANGELOG 条目一一对应
- 历史基线（≤7.3.1）的 schema 变更已含在 radar-init.sql 中，由 `baseline-version=7.3.1`（application.yml）吸收，不回填本目录
- 迁移文件一经发布（tag）不可修改；写法要求幂等谨慎（Flyway 自身保证执行一次，但 MySQL DDL 无事务，失败需人工处理后重跑）
- Mongo / ES 不适用本机制（索引随代码、事件集合无 schema）

## 运行语义（application.yml spring.flyway 段）

- 全新安装：compose initdb 先导 radar-init.sql（非空库）→ 应用启动 Flyway 自动打 baseline 7.3.1 → 应用本目录后续迁移
- 存量升级：同上（首次启动打 baseline，不触碰现有表），之后只执行新版本迁移
- 多副本并发启动由 Flyway 内部锁保证安全
