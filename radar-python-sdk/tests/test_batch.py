"""批量助手单测：顺序对齐 / 错误隔离 / 计数 / 压测冒烟。"""

from __future__ import annotations

import pytest

from radar_sdk import RadarApiError, RadarError, BatchItem, benchmark, decide_batch

from .conftest import GOOD_DECISION, VALIDATION_FAILED


class TestDecideBatch:
    def test_results_aligned_with_input_order(self, stub_server, client):
        stub_server.routes = {("POST", "/services/v1/upload"): (200, GOOD_DECISION, 0)}
        items = [BatchItem(guid="g", event={"n": i}) for i in range(5)]
        batch = decide_batch(client, items, max_workers=4)
        assert batch.ok_count == 5
        assert batch.error_count == 0
        assert len(batch.results) == 5
        assert all(not isinstance(r, RadarError) for r in batch.results)
        # 每笔自动生成的 req_id 唯一（从桩收到的请求体校验）
        import json as _json
        req_ids = {_json.loads(body)["reqId"] for _, _, body, _ in stub_server.seen}
        assert len(req_ids) == 5

    def test_error_isolation_keeps_order(self, stub_server, client):
        stub_server.routes = {
            ("POST", "/services/v1/upload"): (200, VALIDATION_FAILED, 0),  # 默认全失败
        }
        items = [BatchItem(guid="g", event={"n": i}) for i in range(4)]
        batch = decide_batch(client, items, max_workers=2)
        assert batch.error_count == 4
        assert all(isinstance(r, RadarError) for r in batch.results)
        assert batch.errors()[0][0] == 0  # 失败项带输入下标

    def test_empty_batch(self, client):
        batch = decide_batch(client, [])
        assert batch.results == []
        assert batch.ok_count == 0


class TestBenchmark:
    def test_benchmark_smoke(self, stub_server, client):
        stub_server.routes = {("POST", "/services/v1/upload"): (200, GOOD_DECISION, 0)}
        report = benchmark(client, guid="g", event={"userId": "u1"}, total=10, max_workers=4)
        assert report.total == 10
        assert report.ok == 10
        assert report.qps > 0
        assert report.latency_ms_p50 >= 0
        assert "qps=" in report.summary()
