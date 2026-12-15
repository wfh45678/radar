package cn.riskengine.radar.sdk;

/** 响应不可解析：HTTP 2xx 但 body 不是合法 JSON（反代错误页/网关异常）。 */
public class RadarResponseException extends RadarException {

    public RadarResponseException(String message) {
        super(message);
    }
}
