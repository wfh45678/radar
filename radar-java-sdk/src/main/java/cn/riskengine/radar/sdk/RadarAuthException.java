package cn.riskengine.radar.sdk;

/** 鉴权失败（HTTP 401/403）：开源引擎端点默认无鉴权，此类为网关/反代前置鉴权场景预留。 */
public class RadarAuthException extends RadarException {

    public RadarAuthException(String message) {
        super(message);
    }
}
