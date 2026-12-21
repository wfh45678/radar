"""测试共享：本地 HTTP 决策引擎桩（stdlib，零新测试依赖）。"""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from radar_sdk import RadarClient

GOOD_DECISION = {
    "success": True,
    "msg": "",
    "code": "100",
    "data": {},
    "features": {"ip_day_agg_1d": 42, "model_score": 0.83},
    "strategies": {"s1": {"finalScore": 83, "finalDecision": "REVIEW"}},
    "hitsDetail": {
        "s1": [
            {"key": "R001", "value": 30.0, "desc": "同一IP当日登录>5次"},
            {"key": "R002", "value": 10.0, "desc": "异地设备登录"},
        ]
    },
    "respTimes": {"features": 12, "strategies": 5},
}

VALIDATION_FAILED = {
    "success": False,
    "msg": "参数校验不通过",
    "code": "100",
    "data": {"amount": "必填"},
}


class _StubHandler(BaseHTTPRequestHandler):
    """按配置分发：routes[(method, path)] -> (status, body_dict_or_bytes, delay_s)。"""

    routes: dict = {}
    seen: list = []  # [(method, path, body_bytes)]
    lock = threading.Lock()

    def log_message(self, *args):  # noqa: N802 - 静音默认日志
        pass

    def _handle(self, method: str) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        with self.lock:
            self.seen.append((method, self.path, body, dict(self.headers)))
        key = (method, self.path.split("?")[0])
        spec = self.routes.get(key)
        if spec is None:
            self.send_response(404)
            self.end_headers()
            return
        status, payload, delay = spec
        if delay:
            threading.Event().wait(delay)
        if callable(status):
            status = status()
        if status == 0:
            # 约定：status=0 → 不发响应直接断连——模拟连接阶段失败（供重试语义测试用）
            self.close_connection = True
            return
        data = payload if isinstance(payload, bytes) else json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):  # noqa: N802
        self._handle("POST")

    def do_GET(self):  # noqa: N802
        self._handle("GET")


class StubServer:
    """server 包装：routes/seen 代理到 handler 类属性（handler 与 server 实例分离）。"""

    def __init__(self, server: ThreadingHTTPServer):
        self._server = server

    @property
    def server_address(self):
        return self._server.server_address

    def shutdown(self) -> None:
        self._server.shutdown()

    @property
    def routes(self) -> dict:
        return _StubHandler.routes

    @routes.setter
    def routes(self, value: dict) -> None:
        _StubHandler.routes = value

    @property
    def seen(self) -> list:
        return _StubHandler.seen


@pytest.fixture()
def stub_server():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _StubHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    _StubHandler.routes = {}
    _StubHandler.seen = []
    yield StubServer(server)
    server.shutdown()
    server.server_close()


@pytest.fixture()
def client(stub_server):
    with RadarClient(base_url=f"http://127.0.0.1:{stub_server.server_address[1]}",
                     timeout=5, retries=1) as radar_client:
        yield radar_client
