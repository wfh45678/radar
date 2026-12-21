"""Radar 实时决策引擎 Python 客户端（同步）。

只覆盖引擎端决策调用侧（``POST /services/v1/upload``、``GET /services/v1/getScore``），
**不含任何管理端 API**（多租户/RBAC/配置管理是企业版管理面，不在开源 SDK 范围）。
"""

from __future__ import annotations

import time
import uuid
from typing import Any

import requests

from .exceptions import RadarApiError, RadarAuthError, RadarConnectionError, RadarResponseError
from .models import DecisionResult

__all__ = ["RadarClient"]

DEFAULT_TIMEOUT = 10.0
"""默认超时（秒）。实时决策线上口径通常为百毫秒级，10s 是宽松的开发默认值。"""

# 连接阶段失败重试的安全语义：连接未建立=服务端必然未收到请求，重试不会产生重复事件。
# 读超时不在此列（请求可能已到达并产生事件落库），SDK 不对其重试。
_CONNECT_MAX_RETRIES = 2


class RadarClient:
    """Radar 实时决策引擎客户端。

    Args:
        base_url: 引擎地址（如 ``http://radar-host:6580``，不带路径尾斜杠也可）。
        timeout: 单请求超时秒数（默认 10）。
        retries: 连接阶段失败的最大重试次数（默认 1，只重试连接建立失败，
            不重试读超时——避免重复事件落库）。
        headers: 附加请求头。开源引擎端点默认无鉴权；若你的部署在引擎前置了
            网关/反代鉴权，在此传入如 ``{"X-API-KEY": "..."}`` 即可，SDK 不做协议假设。
            SDK 每请求自动携带防重放头 ``X-Timestamp``（UTC epoch 秒）与 ``X-Nonce``
            （每次尝试新生成；服务端未开启防重放时忽略），传入同名键即覆盖自动值
            （高级用法：nonce 撞车会被服务端拒，风险自负）。

    Raises:
        ValueError: base_url 为空。
    """

    def __init__(self, base_url: str, timeout: float = DEFAULT_TIMEOUT,
                 retries: int = 1, headers: dict[str, str] | None = None) -> None:
        if not base_url or not base_url.strip():
            raise ValueError("base_url 不能为空")
        self._base_url = base_url.strip().rstrip("/")
        self._timeout = timeout
        self._retries = max(0, int(retries))
        self._headers: dict[str, str] = {"Content-Type": "application/json"}
        if headers:
            self._headers.update(headers)
        self._session = requests.Session()

    # ===== 实时决策 =====

    def decide(self, guid: str, event: dict[str, Any],
               req_id: str | None = None, allow_duplicate: bool | None = None) -> DecisionResult:
        """提交一笔事件并同步获取实时决策结果。

        Args:
            guid: 场景 GUID（管理端场景详情可见；对应引擎请求体的 ``guid``）。
            event: 事件字段平铺 dict（字段名与场景字段定义一致，如
                ``{"userId": "u1", "amount": 990, "userIP": "1.2.3.4", ...}``）。
                引擎开启字段校验时，缺字段/类型不符会抛 :class:`RadarApiError`
                （payload.data 含校验明细）。
            req_id: 请求流水号（幂等键；缺省自动生成 UUID）。
            allow_duplicate: 是否允许重复事件（对应 ``isDuplicate=true``）；
                None 表示不传该参数（引擎默认不允许）。

        Returns:
            DecisionResult（success=False 时抛 :class:`RadarApiError`，
            失败原因在 ``msg``，参数校验明细在 ``payload.data``）。
        """
        body: dict[str, Any] = {
            "guid": guid,
            "reqId": req_id or uuid.uuid4().hex,
            "jsonInfo": event,
        }
        params = {"isDuplicate": "true"} if allow_duplicate else None
        payload = self._post_json("/services/v1/upload", body, params=params)
        result = DecisionResult.from_response(payload)
        if not result.success:
            raise RadarApiError(
                f"决策失败: {result.msg or '(无描述)'} (code={result.code})",
                code=result.code, msg=result.msg, payload=payload,
            )
        return result

    def get_score(self, guid: str, req_id: str) -> DecisionResult:
        """按流水号回查缓存的决策结果（结果过期返回 code="601"，抛 :class:`RadarApiError`）。"""
        resp = self._request("GET", "/services/v1/getScore",
                             params={"scenarioGuid": guid, "reqId": req_id})
        payload = self._parse_json(resp)
        result = DecisionResult.from_response(payload)
        if not result.success:
            raise RadarApiError(
                f"结果查询失败: {result.msg or '(无描述)'} (code={result.code})",
                code=result.code, msg=result.msg, payload=payload,
            )
        return result

    # ===== HTTP 与错误分类 =====

    def _post_json(self, path: str, body: dict[str, Any],
                   params: dict[str, str] | None = None) -> dict[str, Any]:
        resp = self._request("POST", path, json_body=body, params=params)
        return self._parse_json(resp)

    def _request(self, method: str, path: str, json_body: dict[str, Any] | None = None,
                 params: dict[str, str] | None = None) -> requests.Response:
        url = self._base_url + path
        max_attempts = self._retries + 1
        for attempt in range(max_attempts):
            # 防重放头每次尝试新生成（nonce 契约=每次请求唯一，含重试路径）；
            # ``**self._headers`` 在后 → 用户 headers 里的同名键优先于自动值。
            headers = {
                "X-Timestamp": str(int(time.time())),
                "X-Nonce": uuid.uuid4().hex,
                **self._headers,
            }
            try:
                resp = self._session.request(
                    method, url, json=json_body, params=params,
                    headers=headers, timeout=self._timeout,
                )
                return self._raise_for_status(resp)
            except requests.exceptions.ConnectionError as e:
                # 连接阶段失败：请求未到达服务端，可安全重试
                if attempt == max_attempts - 1:
                    raise RadarConnectionError(
                        f"无法连接 {self._base_url}（重试 {self._retries} 次后仍失败）: {e}") from e
            except requests.exceptions.Timeout as e:
                # 读超时：请求可能已到达服务端（可能已产生事件），绝不重试
                raise RadarConnectionError(
                    f"请求超时（{self._timeout}s，读超时不自动重试——"
                    f"事件可能已到达服务端，请用新 req_id 重试）: {e}") from e
        raise RadarConnectionError("unreachable")  # pragma: no cover

    @staticmethod
    def _raise_for_status(resp: requests.Response) -> requests.Response:
        if resp.status_code in (401, 403):
            raise RadarAuthError(f"鉴权失败 (HTTP {resp.status_code})——检查网关/反代鉴权配置")
        if resp.status_code >= 400:
            raise RadarApiError(f"引擎返回错误 (HTTP {resp.status_code}): {resp.text[:200]}",
                                payload=None)
        return resp

    @staticmethod
    def _parse_json(resp: requests.Response) -> dict[str, Any]:
        try:
            payload = resp.json()
        except ValueError as e:
            raise RadarResponseError(
                f"响应不是合法 JSON (HTTP {resp.status_code})——检查是否命中了反向代理错误页: "
                f"{resp.text[:120]}") from e
        if not isinstance(payload, dict):
            raise RadarResponseError(f"响应结构不符（期望 JSON 对象）: {str(payload)[:120]}")
        return payload

    # ===== 资源 =====

    def close(self) -> None:
        """释放底层连接池。客户端也可作上下文管理器使用。"""
        self._session.close()

    def __enter__(self) -> "RadarClient":
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()
