package cn.riskengine.radar.sdk;

/** Radar SDK 异常基类（按可处置性分四类，调用方据此分流处理）。 */
public class RadarException extends RuntimeException {

    public RadarException(String message) {
        super(message);
    }
}
