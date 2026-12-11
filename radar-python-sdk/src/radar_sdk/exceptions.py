"""Radar Python SDK 异常体系（按可处置性分类，调用方据此分流处理）。"""

from __future__ import annotations


class RadarError(Exception):
    """Radar SDK 异常基类。"""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class RadarConnectionError(RadarError):
    """网络层失败：连接建立失败 / DNS 解析失败 / 读超时。

    连接建立失败时请求未到达服务端，重试是安全的；
    读超时时请求可能已到达服务端，重试可能产生重复事件——SDK 默认不重试读超时。
    """


class RadarAuthError(RadarError):
    """鉴权失败（HTTP 401/403）。开源引擎端点默认无鉴权，此类为企业网关/反代前置鉴权场景预留。"""


class RadarApiError(RadarError):
    """服务端返回的业务失败：HTTP 非 2xx，或决策响应 success=false。

    Attributes:
        code: 引擎结果码（如 "100" 正常、"601" 结果过期）；HTTP 错误时为 None。
        msg: 服务端描述（如「参数校验不通过」及其明细）。
        payload: 失败响应的完整 JSON（如参数校验明细在 data 中），无法解析时为 None。
    """

    def __init__(self, message: str, code: str | None = None,
                 msg: str | None = None, payload: dict | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.msg = msg
        self.payload = payload


class RadarResponseError(RadarError):
    """响应不可解析：HTTP 2xx 但 body 不是合法 JSON 或结构不符（反代截断/网关异常页等）。"""
