package com.pgmmers.radar.test;

import com.pgmmers.radar.controller.engine.SyncLabelRequest;
import com.pgmmers.radar.mapper.DecisionLabelMapper;
import com.pgmmers.radar.mapper.ScenarioMapper;
import com.pgmmers.radar.model.entity.DecisionLabelPO;
import com.pgmmers.radar.model.entity.ScenarioPO;
import com.pgmmers.radar.service.common.CommonResult;
import com.pgmmers.radar.service.impl.label.DecisionLabelServiceImpl;
import com.pgmmers.radar.service.search.SearchEngineService;
import com.pgmmers.radar.service.search.SearchResult;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * L1 纯单测（v7.4 标签回流 lite）：syncLabel 落库语义（快照缺失可读失败 / latest wins 覆盖）
 * 与效果报表三层聚合口径（主策略 risk 作模型级结果、规则精准率/误杀率、标注覆盖率）。
 */
@ExtendWith(MockitoExtension.class)
public class DecisionLabelServiceTest {

    @Mock
    private DecisionLabelMapper labelMapper;

    @Mock
    private ScenarioMapper scenarioMapper;

    @Mock
    private SearchEngineService searchService;

    @InjectMocks
    private DecisionLabelServiceImpl service;

    private static final String GUID = "GUID-1";

    private ScenarioPO scenario() {
        ScenarioPO model = new ScenarioPO();
        model.setId(1L);
        model.setGuid(GUID);
        model.setEntryName("eventId");
        model.setReferenceDate("eventTime");
        return model;
    }

    private void stubScenario() {
        lenient().when(scenarioMapper.selectById(1L)).thenReturn(scenario());
        lenient().when(scenarioMapper.selectOne(any())).thenReturn(scenario());
    }

    private static final String SNAPSHOT_DOC = "{\"_id\":\"req-1\",\"fields\":{\"eventId\":\"E1\",\"eventTime\":1765400000000},"
            + "\"strategies\":{\"s1\":{\"risk\":\"reject\",\"finalScore\":83}},"
            + "\"hitsDetail\":{\"s1\":[{\"key\":\"R001\",\"value\":80,\"desc\":\"规则一\"}]}}";

    @Test
    @DisplayName("场景不存在 → success=false + 可读 msg")
    public void scenarioMissingFails() {
        when(scenarioMapper.selectOne(any())).thenReturn(null);
        SyncLabelRequest request = new SyncLabelRequest();
        request.setGuid("nope");
        request.setEventId("E1");
        request.setLabel(SyncLabelRequest.FRAUD_CONFIRMED);
        CommonResult result = service.saveLabel(request);
        Assertions.assertFalse(result.isSuccess());
        Assertions.assertTrue(result.getMsg().contains("场景不存在"), result.getMsg());
        verify(labelMapper, never()).insert(any(DecisionLabelPO.class));
    }

    @Test
    @DisplayName("ES 查不到决策 → success=false + 可读 msg（不落库）")
    public void snapshotMissingFails() throws java.io.IOException {
        stubScenario();
        when(searchService.search(anyString(), any(co.elastic.clients.elasticsearch._types.query_dsl.Query.class), isNull(), eq(0), eq(10)))
                .thenReturn(new SearchResult(0, List.of()));
        SyncLabelRequest request = new SyncLabelRequest();
        request.setGuid(GUID);
        request.setEventId("E-none");
        request.setLabel(SyncLabelRequest.FALSE_POSITIVE);
        CommonResult result = service.saveLabel(request);
        Assertions.assertFalse(result.isSuccess());
        Assertions.assertTrue(result.getMsg().contains("未找到该事件的决策记录"), result.getMsg());
        verify(labelMapper, never()).insert(any(DecisionLabelPO.class));
    }

    @Test
    @DisplayName("新标注 insert：快照写入（strategies/hitsDetail/reqId）")
    public void insertWritesSnapshot() throws java.io.IOException {
        stubScenario();
        when(searchService.search(anyString(), any(co.elastic.clients.elasticsearch._types.query_dsl.Query.class), isNull(), eq(0), eq(10)))
                .thenReturn(new SearchResult(1, List.of(SNAPSHOT_DOC)));
        SyncLabelRequest request = new SyncLabelRequest();
        request.setGuid(GUID);
        request.setEventId("E1");
        request.setLabel(SyncLabelRequest.FRAUD_CONFIRMED);
        request.setSource("case-system");
        CommonResult result = service.saveLabel(request);
        Assertions.assertTrue(result.isSuccess(), result.getMsg());
        verify(labelMapper).insert(any(DecisionLabelPO.class));
        verify(labelMapper, never()).updateById(any(DecisionLabelPO.class));
    }

    @Test
    @DisplayName("重复推送覆盖（latest wins）：updateById 且 overwritten=true")
    public void overwriteIsLatestWins() throws java.io.IOException {
        stubScenario();
        when(searchService.search(anyString(), any(co.elastic.clients.elasticsearch._types.query_dsl.Query.class), isNull(), eq(0), eq(10)))
                .thenReturn(new SearchResult(1, List.of(SNAPSHOT_DOC)));
        DecisionLabelPO existing = new DecisionLabelPO();
        existing.setId(9L);
        existing.setScenarioGuid(GUID);
        existing.setEventId("E1");
        existing.setLabel(SyncLabelRequest.INCONCLUSIVE);
        when(labelMapper.selectOne(any())).thenReturn(existing);

        SyncLabelRequest request = new SyncLabelRequest();
        request.setGuid(GUID);
        request.setEventId("E1");
        request.setLabel(SyncLabelRequest.FRAUD_CONFIRMED);
        CommonResult result = service.saveLabel(request);
        Assertions.assertTrue(result.isSuccess());
        Assertions.assertEquals(Boolean.TRUE, result.getData().get("overwritten"));
        verify(labelMapper).updateById(any(DecisionLabelPO.class));
        verify(labelMapper, never()).insert(any(DecisionLabelPO.class));
    }

    private DecisionLabelPO labelledRow(String summary, String label) {
        DecisionLabelPO row = new DecisionLabelPO();
        row.setDecisionSummary(summary);
        row.setLabel(label);
        return row;
    }

    private void stubRows(List<DecisionLabelPO> rows) {
        lenient().when(labelMapper.selectList(any())).thenReturn(rows);
    }

    @Test
    @DisplayName("效果报表三层聚合：主策略 risk 作模型级结果 + 规则精准率/误杀率 + 覆盖率")
    public void effectAggregatesThreeLayers() throws java.io.IOException {
        stubScenario();
        String rejectRow = "{\"strategies\":{\"s1\":{\"risk\":\"reject\"}},"
                + "\"hitsDetail\":{\"s1\":[{\"key\":\"R001\"}]}}";
        String passRow = "{\"strategies\":{\"s1\":{\"risk\":\"pass\"}},"
                + "\"hitsDetail\":{\"s1\":[{\"key\":\"R002\"}]}}";
        stubRows(List.of(
                labelledRow(rejectRow, SyncLabelRequest.FRAUD_CONFIRMED),
                labelledRow(rejectRow, SyncLabelRequest.FALSE_POSITIVE),
                labelledRow(passRow, SyncLabelRequest.FRAUD_CONFIRMED)));
        // 窗口总决策数 = 4（ES count），覆盖率 = 3/4 = 75.0
        when(searchService.search(anyString(), any(co.elastic.clients.elasticsearch._types.query_dsl.Query.class), isNull(), eq(0), eq(0)))
                .thenReturn(new SearchResult(4, List.of()));

        CommonResult result = service.effect(1L, 30);
        Assertions.assertTrue(result.isSuccess());
        @SuppressWarnings("unchecked")
        Map<String, Object> model = (Map<String, Object>) result.getData().get("model");
        Assertions.assertEquals(3, model.get("labelled"));
        Assertions.assertEquals(2, model.get("rejected"));
        Assertions.assertEquals(50.0, model.get("precision"), "2 笔 reject 中 1 笔欺诈确认");
        Assertions.assertEquals(50.0, model.get("falsePositiveRate"));
        Assertions.assertEquals(75.0, model.get("coverage"));
        Assertions.assertEquals("s1", model.get("primaryStrategy"));

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> strategies = (List<Map<String, Object>>) result.getData().get("strategies");
        Assertions.assertEquals(1, strategies.size());
        Assertions.assertEquals(50.0, strategies.get(0).get("rejectPrecision"), "s1 的 reject 两行中一行欺诈确认");

        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rules = (List<Map<String, Object>>) result.getData().get("rules");
        Assertions.assertEquals(2, rules.size());
        Map<String, Object> r001 = rules.stream().filter(r -> "R001".equals(r.get("rule"))).findFirst().orElseThrow();
        Assertions.assertEquals(2L, r001.get("labelledHits"));
        Assertions.assertEquals(50.0, r001.get("precision"));
        Assertions.assertEquals(50.0, r001.get("falsePositiveRate"));
    }
}
