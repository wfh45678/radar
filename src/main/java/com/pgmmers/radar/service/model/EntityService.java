package com.pgmmers.radar.service.model;


public interface EntityService {

    int save(Long scenarioId, String jsonString, boolean isAllowDuplicate);

    int save(Long scenarioId, String jsonString, String attachJson, boolean isAllowDuplicate);

    /**
     * update status.
     * @param scenarioId
     * @param eventId
     * @param status
     * @return
     */
    long update(Long scenarioId, String eventId, String status);

}
