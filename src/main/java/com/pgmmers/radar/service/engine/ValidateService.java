package com.pgmmers.radar.service.engine;


import java.util.Map;

/**
 *
 * 参数校验.
 * @author feihu.wang
 * @version Revision 0.0.1
 */
public interface ValidateService {

    public Map<String, Object> validate(Long scenarioId, Map data);

}
