package cn.riskengine.radar.sdk;

/** 网络层失败：连接建立失败 / DNS 解析失败 / 读超时。连接建立失败时请求未到达服务端，重试安全；读超时可能已到达服务端，SDK 不重试（防重复事件）。 */
public class RadarConnectionException extends RadarException {

    public RadarConnectionException(String message) {
        super(message);
    }

    public RadarConnectionException(String message, Throwable cause) {
        super(message);
        initCause(cause);
    }
}
