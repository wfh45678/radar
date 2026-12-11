# 官方模板：营销活动反作弊（campaign-abuse）

> 管理端「模板库」一键创建，模板 key：`campaign-abuse`。适用于**活动参与环节**（抽奖/领券/邀请返利）的行为链反作弊。与营销准入 `promo-abuse`（注册环节小号拦截）互补。

## 适用场景

- **薅羊毛行为链**（同一主体在活动中高频抽奖/领券）识别；
- **小号农场**（设备农场批量账号参与同一活动）识别；
- **邀请返利刷子**（伪造邀请关系套补贴）识别。

与相邻模板的边界：`promo-abuse` 管注册/领奖**准入**（是不是该给这个人资格）；本模板管参与**行为**（拿到资格后有没有超量薅）。大促活动建议两个模板同场景叠加：注册用 promo-abuse，活动动作用本模板。

实体：`userId`（参与用户）；核心事件字段：`activityId`、`actionType`（draw 抽奖 / coupon 领券 / invite 邀请）、`userIP`、`deviceId`、`activityTime`。

## 防线设计（两层结构）

```
事件字段（参与流水/活动/动作类型/IP/设备）
  ├─ ENRICH  插件衍生：IP2LOCATION(userIP) / MOBILE2LOCATION(mobile)
  └─ AGGREGATE 频控：用户/IP/设备 × 三窗口 参与笔数（COUNT）
                  + 设备关联用户数（小号农场）
                  + 用户 1 天邀请动作数（filter: actionType=invite，邀请刷子）
        ↓
规则（评分制，策略 campaign_exception：median=40 / high=80 分级 → pass / review / reject）
```

**为什么这么设计**（调优依据）：

- **参与频度按动作语义分窗**：抽奖类活动正常用户的参与节奏是分钟级间隔，10 分钟 >10 次（30 分）基本是脚本连点；日累计 >20 次（20 分）覆盖"早中晚各薅一轮"的轻度脚本。阈值按活动玩法调整——签到类活动天然高频，应上调或按 actionType 拆分场景。
- **设备聚集是最强信号（40 分）**：同设备 1 天关联用户数 >5——一台设备一天出现 5 个账号参与同一活动，正常共享设备（家庭平板）也难达到；这是设备农场的直接指纹，所以给最高分档。
- **邀请返利单独设规则（40 分）**：邀请返利的套利形态是"一个真人操控 N 个小号互相邀请"，特征是单用户 1 天邀请动作 >10 次——正常用户一天发 10 个真实邀请几乎不可能（社交裂变的自然速率远低于此）。AGGREGATE 的 filter 按 `actionType=invite` 过滤，只统计邀请动作不污染总频度。
- **误杀权衡**：活动期公司/校园 NAT 出口会出现同 IP 高参与，IP 维度只给 30 分参与汇总；被误伤的真实高活用户由 review 分级人工核实，不建议直接 reject（营销误杀伤口碑）。

## 规则清单

| 规则 | 触发条件 | 分值 | 处置逻辑 |
|---|---|---|---|
| rule_401 | 1 天内同用户参与次数 ≥20 | 20 | 计分 |
| rule_402 | 10 分钟内同用户参与次数 ≥10 | 30 | 计分 |
| rule_403 | 1 天内同 IP 参与次数 ≥30 | 30 | 计分 |
| rule_404 | 1 天内同设备参与次数 ≥10 | 30 | 计分 |
| rule_405 | 1 天内同设备关联用户数 ≥5（小号农场） | 40 | 计分 |
| rule_406 | 1 天内同用户邀请动作数 ≥10（返利刷子） | 40 | 计分 |

## Demo 数据验证

一键创建后即可用下方事件跑通（`actionType=invite` 触发 rule_406 邀请刷子）：

```bash
curl -X POST http://localhost:6580/services/v1/upload -H "Content-Type: application/json" -d '{
  "guid": "<场景GUID>",
  "reqId": "demo-camp-001",
  "jsonInfo": {
    "eventId": "demo-camp-001",
    "activityTime": 1765400000000,
    "userId": "demo-user-001",
    "activityId": "double11-draw",
    "actionType": "draw",
    "userIP": "223.104.3.66",
    "deviceId": "demo-device-001",
    "mobile": "13800138000"
  }
}'
```

连发 11 笔 `actionType=invite`（改 `eventId`/`reqId`）触发邀请刷子 rule_406；换 5 个不同 `userId` 用同一 `deviceId` 提交触发小号农场 rule_405。
