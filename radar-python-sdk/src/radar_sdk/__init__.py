"""radar-sdk-py：Radar 实时风控决策引擎官方 Python 客户端。

示例::

    from radar_sdk import RadarClient

    with RadarClient(base_url="http://localhost:6580") as client:
        decision = client.decide(guid="<场景GUID>", event={"userId": "u1", "amount": 990})
        for rule in decision.hit_rules():
            print(rule.key, rule.value, rule.desc)
"""

from .batch import BatchItem, BatchResult, BenchmarkReport, benchmark, decide_batch
from .client import RadarClient
from .exceptions import (
    RadarApiError,
    RadarAuthError,
    RadarConnectionError,
    RadarError,
    RadarResponseError,
)
from .models import DecisionResult, HitRule

__version__ = "0.1.0"

__all__ = [
    "RadarClient",
    "DecisionResult",
    "HitRule",
    "BatchItem",
    "BatchResult",
    "decide_batch",
    "BenchmarkReport",
    "benchmark",
    "RadarError",
    "RadarConnectionError",
    "RadarAuthError",
    "RadarApiError",
    "RadarResponseError",
    "__version__",
]
