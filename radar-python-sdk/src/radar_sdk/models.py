"""决策结果对象化：保留原始 JSON 全量字段，同时透出便捷访问器。"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class HitRule:
    """单条命中规则明细（引擎响应 hitsDetail 的元素）。

    Attributes:
        key: 规则标识（ruleCode）。
        value: 规则得分贡献。
        desc: 规则描述（通常含触发条件的人话解释）。
    """

    key: str
    value: float | None
    desc: str

    @classmethod
    def from_raw(cls, raw: dict[str, Any]) -> "HitRule":
        value = raw.get("value")
        return cls(
            key=str(raw.get("key", "")),
            value=float(value) if value is not None else None,
            desc=str(raw.get("desc", "")),
        )


@dataclass(frozen=True)
class DecisionResult:
    """一次实时决策的结果。

    直接属性对应引擎响应根级字段（AntiFraudProcessResult，与 success/msg/code 平级）；
    ``raw`` 保留完整原始 JSON（引擎后续新增字段无需升级 SDK 即可读取）。
    """

    raw: dict[str, Any] = field(repr=False, default_factory=dict)
    success: bool = False
    msg: str = ""
    code: str = "100"

    @classmethod
    def from_response(cls, payload: dict[str, Any]) -> "DecisionResult":
        return cls(
            raw=payload,
            success=bool(payload.get("success", False)),
            msg=str(payload.get("msg", "")),
            code=str(payload.get("code", "100")),
        )

    # ===== 便捷访问器（均为只读投影，缺失时返回 None/空而不抛错） =====

    @property
    def features(self) -> dict[str, Any] | None:
        """特征计算结果（featureName → 值，含 ENRICH/DERIVED/AGGREGATE/RATIO/MODEL 各类型产出）。"""
        return self.raw.get("features")

    @property
    def strategies(self) -> dict[str, Any] | None:
        """策略执行结果（strategyKey → 执行明细，含最终得分与处置）。"""
        return self.raw.get("strategies")

    @property
    def resp_times(self) -> dict[str, Any] | None:
        """各阶段耗时（毫秒）：{"features": x, "strategies": y}。"""
        return self.raw.get("respTimes")

    @property
    def hits_detail(self) -> dict[str, list[HitRule]] | None:
        """命中规则明细（按策略分组）：strategyKey → [HitRule]。trace 透出的主要形态。"""
        raw = self.raw.get("hitsDetail")
        if not isinstance(raw, dict):
            return None
        grouped: dict[str, list[HitRule]] = {}
        for strategy_key, rules in raw.items():
            items = rules if isinstance(rules, list) else []
            grouped[str(strategy_key)] = [HitRule.from_raw(r) for r in items if isinstance(r, dict)]
        return grouped

    def hit_rules(self) -> list[HitRule]:
        """全部命中规则的扁平列表（跨策略合并，按引擎返回顺序）。"""
        grouped = self.hits_detail or {}
        flat: list[HitRule] = []
        for rules in grouped.values():
            flat.extend(rules)
        return flat
