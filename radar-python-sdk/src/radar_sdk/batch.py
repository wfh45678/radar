"""批量决策助手与简单压测工具（并发调用单笔接口——引擎无服务端批量端点）。

错误隔离：批量中单笔失败不影响其他事件，失败项在结果列表中为异常实例（含原始 req_id）。
"""

from __future__ import annotations

import time
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass, field
from typing import Any, Iterable

from .client import RadarClient
from .exceptions import RadarError
from .models import DecisionResult


@dataclass(frozen=True)
class BatchItem:
    """批量调用中的单笔事件。req_id 缺省时自动生成。"""

    guid: str
    event: dict[str, Any]
    req_id: str = ""

    def with_req_id(self) -> "BatchItem":
        return BatchItem(self.guid, self.event, self.req_id or uuid.uuid4().hex)


@dataclass
class BatchResult:
    """批量调用结果：与输入等长且按输入顺序对齐；失败项为 RadarError 实例。"""

    results: list[DecisionResult | RadarError] = field(default_factory=list)
    """决策结果或异常（按输入顺序；``isinstance(item, RadarError)`` 区分失败）。"""

    ok_count: int = 0
    error_count: int = 0
    elapsed_seconds: float = 0.0

    def errors(self) -> list[tuple[int, RadarError]]:
        """失败项及输入下标（定位用）。"""
        return [(i, r) for i, r in enumerate(self.results) if isinstance(r, RadarError)]


def decide_batch(client: RadarClient, items: Iterable[BatchItem],
                 max_workers: int = 8) -> BatchResult:
    """并发提交一批事件（线程池，顺序与输入对齐）。

    Args:
        client: :class:`RadarClient` 实例（线程安全：requests.Session 并发复用）。
        items: 批量事件。
        max_workers: 并发度（默认 8；压测时可调大）。

    Returns:
        BatchResult：results 与输入等长且顺序一致。
    """
    batch = [item.with_req_id() for item in items]
    result = BatchResult(results=[RadarError("not executed")] * len(batch))
    if not batch:
        return result

    start = time.monotonic()
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        futures = {
            pool.submit(client.decide, item.guid, item.event, item.req_id): idx
            for idx, item in enumerate(batch)
        }
        for future in as_completed(futures):
            idx = futures[future]
            try:
                result.results[idx] = future.result()
                result.ok_count += 1
            except RadarError as e:
                result.results[idx] = e
                result.error_count += 1
    result.elapsed_seconds = time.monotonic() - start
    return result


@dataclass
class BenchmarkReport:
    """压测摘要（rep_num/latency 单位见字段注释）。"""

    total: int
    ok: int
    errors: int
    elapsed_seconds: float
    qps: float
    latency_ms_p50: float
    latency_ms_p95: float
    latency_ms_p99: float

    def summary(self) -> str:
        return (
            f"total={self.total} ok={self.ok} errors={self.errors} "
            f"elapsed={self.elapsed_seconds:.2f}s qps={self.qps:.1f} "
            f"p50={self.latency_ms_p50:.0f}ms p95={self.latency_ms_p95:.0f}ms "
            f"p99={self.latency_ms_p99:.0f}ms"
        )


def benchmark(client: RadarClient, guid: str, event: dict[str, Any],
              total: int = 100, max_workers: int = 8) -> BenchmarkReport:
    """对单场景同一事件模板做简单压测（复用批量通道，可复用为性能基准客户端）。

    注意：同一事件模板反复提交（req_id 每笔新生成）会随特征聚合产生累积效应，
    精确基准请使用空载场景或独立压测环境。
    """
    items = [BatchItem(guid=guid, event=event) for _ in range(total)]
    batch = decide_batch(client, items, max_workers=max_workers)
    latencies = sorted(
        item.resp_times.get("features", 0) + item.resp_times.get("strategies", 0)
        for item in batch.results if isinstance(item, DecisionResult)
    )

    def pct(p: float) -> float:
        if not latencies:
            return 0.0
        idx = min(len(latencies) - 1, max(0, int(round(p / 100 * len(latencies))) - 1))
        return float(latencies[idx])

    elapsed = batch.elapsed_seconds
    return BenchmarkReport(
        total=total,
        ok=batch.ok_count,
        errors=batch.error_count,
        elapsed_seconds=elapsed,
        qps=total / elapsed if elapsed > 0 else 0.0,
        latency_ms_p50=pct(50),
        latency_ms_p95=pct(95),
        latency_ms_p99=pct(99),
    )
