package cn.riskengine.radar.sdk;

import java.util.Map;

/** 引擎返回的业务失败：HTTP 非 2xx 或决策响应 success=false。携带 code/msg/payload。 */
public class RadarApiException extends RadarException {

    private final String code;
    private final String msg;
    private final Map<String, Object> payload;

    public RadarApiException(String message) {
        this(message, null, null, null);
    }

    public RadarApiException(String message, String code, String msg, Map<String, Object> payload) {
        super(message);
        this.code = code;
        this.msg = msg;
        this.payload = payload;
    }

    public String getCode() {
        return code;
    }

    public String getMsg() {
        return msg;
    }

    public Map<String, Object> getPayload() {
        return payload;
    }
}
