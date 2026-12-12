package com.pgmmers.radar.test;

import com.pgmmers.radar.enums.StrategyType;
import com.pgmmers.radar.model.vo.model.FieldVO;
import com.pgmmers.radar.model.vo.model.ScenarioVO;
import com.pgmmers.radar.model.vo.model.StrategyVO;
import com.pgmmers.radar.service.engine.backtest.BacktestService;
import com.pgmmers.radar.service.engine.strategy.StrategyExecutor;
import com.pgmmers.radar.service.engine.strategy.StrategyOutcome;
import com.pgmmers.radar.service.engine.vo.HitObject;
import com.pgmmers.radar.service.impl.engine.backtest.BacktestServiceImpl;
import com.pgmmers.radar.service.impl.engine.strategy.StrategyExecutorRegistry;
import com.pgmmers.radar.service.model.DataListsService;
import com.pgmmers.radar.service.model.FieldService;
import com.pgmmers.radar.service.model.ScenarioService;
import com.pgmmers.radar.service.model.StrategyService;
import com.pgmmers.radar.service.search.SearchEngineService;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * L1 纯单测（v7.1 策略回测）：回测四军规下的核心语义——
 * 沙箱决策分布累计、对照同源（生产分布读文档 strategies）、逐规则命中对比（join=策略名+label）、
 * 上限截断、无对照/未回放标注、字段字典差异提示、单策略异常隔离。
 */
@ExtendWith(MockitoExtension.class)
public class BacktestServiceTest {

    @Mock
    private ScenarioService scenarioService;

    @Mock
    private StrategyService strategyService;

    @Mock
    private DataListsService dataListsService;

    @Mock
    private FieldService fieldService;

    @Mock
    private SearchEngineService searchService;

    @Mock
    private StrategyExecutorRegistry executorRegistry;

    @InjectMocks
    private BacktestServiceImpl backtestService;

    private ScenarioVO source;

    private ScenarioVO target;

    private StrategyVO strategy;

    @BeforeEach
    void setUp() throws IOException {
        source = new ScenarioVO();
        source.setId(1L);
        source.setLabel("生产场景");
        source.setGuid("Source-Guid");
        source.setReferenceDate("eventTime");
        target = new ScenarioVO();
        target.setId(2L);
        target.setLabel("副本场景");
        target.setGuid("Target-Guid");
        target.setReferenceDate("eventTime");

        strategy = new StrategyVO();
        strategy.setId(10L);
        strategy.setStrategyName("交易风控");
        strategy.setType(StrategyType.RULE_SET.name());
        strategy.setStatus(1);

        lenient().when(scenarioService.getScenarioById(1L)).thenReturn(source);
        lenient().when(scenarioService.getScenarioById(2L)).thenReturn(target);
        lenient().when(searchService.indexExist(eq("source-guid"))).thenReturn(true);
        lenient().when(strategyService.listStrategy(2L)).thenReturn(List.of(strategy));
        lenient().when(dataListsService.getDataListMap(2L)).thenReturn(Map.of());
        lenient().when(fieldService.listField(any())).thenReturn(List.of());
    }

    private static String doc(String risk, String ruleLabel, long amount) {
        return "{\"fields\":{\"eventTime\":1700000000000,\"amount\":" + amount + "},"
                + "\"features\":{\"f1\":1},"
                + "\"strategies\":{\"交易风控\":{\"risk\":\"" + risk + "\",\"score\":10}},"
                + "\"hitsDetail\":{\"交易风控\":{"
                + (ruleLabel == null ? "" : "\"rule_77\":{\"key\":\"77\",\"value\":5,\"desc\":\"" + ruleLabel + "\"}")
                + "}}}";
    }

    private static String doc(String risk, String ruleLabel) {
        return doc(risk, ruleLabel, 100L);
    }

    /** 沙箱执行器：首事件 reject（命中规则 label=大额），其余 pass 不命中。 */
    private StrategyExecutor sandboxExecutor() {
        return new StrategyExecutor() {
            @Override
            public StrategyType type() {
                return StrategyType.RULE_SET;
            }

            @Override
            public StrategyOutcome execute(StrategyVO s, Map<String, Map<String, ?>> data, Map<String, ?> lists) {
                StrategyOutcome outcome = new StrategyOutcome();
                String amount = String.valueOf(data.get("fields").get("amount"));
                if ("100".equals(amount)) {
                    outcome.setRisk("reject");
                    outcome.setScore(new java.math.BigDecimal("50"));
                    HitObject hit = new HitObject();
                    hit.setKey("88");
                    hit.setDesc("大额");
                    hit.setValue(50.0);
                    outcome.getHits2().put("rule_88", hit);
                } else {
                    outcome.setRisk("pass");
                }
                return outcome;
            }
        };
    }

    private void stubPages(List<String> docs) throws IOException {
        lenient().when(searchService.count(eq("source-guid"), any(), isNull())).thenReturn((long) docs.size());
        lenient().when(searchService.searchAfter(eq("source-guid"), any(), isNull(), anyInt()))
                .thenReturn(new SearchEngineService.SearchAfterPage(docs, null));
    }

    @Test
    @DisplayName("沙箱重放与生产对照：分布/规则命中累计 + 无对照规则单侧展示")
    void backtestCompare() throws IOException {
        // 生产：2 reject（rule_77 老规则 命中 2）+ 1 pass（无命中）；沙箱：amount=100 的事件 reject（rule_88 大额）
        stubPages(List.of(doc("reject", "老规则", 100), doc("reject", "老规则", 200), doc("pass", null, 300)));
        when(executorRegistry.get(StrategyType.RULE_SET)).thenReturn(sandboxExecutor());

        BacktestService.BacktestReport report = backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 0L, 1700000001000L, null));

        Assertions.assertEquals(3, report.total());
        Assertions.assertEquals(3, report.sampled());
        Assertions.assertFalse(report.truncated());
        Assertions.assertEquals(1, report.strategies().size());
        BacktestService.StrategyCompare compare = report.strategies().get(0);
        Assertions.assertEquals("交易风控", compare.strategy());
        Assertions.assertTrue(compare.comparable());
        Assertions.assertEquals(2, compare.prod().reject());
        Assertions.assertEquals(1, compare.prod().pass());
        Assertions.assertEquals(1, compare.sand().reject());
        Assertions.assertEquals(2, compare.sand().pass());
        // 规则对比：老规则（生产 2 / 沙箱 null）、大额（生产 null / 沙箱 1）——各单侧、comparable=false
        Assertions.assertEquals(2, compare.rules().size());
        BacktestService.RuleCompare old = compare.rules().stream()
                .filter(r -> r.ruleLabel().equals("老规则")).findFirst().orElseThrow();
        Assertions.assertEquals(2L, old.prodHits());
        Assertions.assertNull(old.sandHits());
        Assertions.assertFalse(old.comparable());
        BacktestService.RuleCompare added = compare.rules().stream()
                .filter(r -> r.ruleLabel().equals("大额")).findFirst().orElseThrow();
        Assertions.assertNull(added.prodHits());
        Assertions.assertEquals(1L, added.sandHits());
    }

    @Test
    @DisplayName("沙箱新增策略无生产对照（comparable=false）+ 生产策略未回放标注")
    void noCounterpartAndNotReplayed() throws IOException {
        // 文档里的生产策略叫「旧策略」，沙箱配置叫「交易风控」→ 双向失配
        String doc = "{\"fields\":{\"amount\":100},\"features\":{},"
                + "\"strategies\":{\"旧策略\":{\"risk\":\"pass\",\"score\":0}},\"hitsDetail\":{}}";
        stubPages(List.of(doc));
        when(executorRegistry.get(StrategyType.RULE_SET)).thenReturn(sandboxExecutor());

        BacktestService.BacktestReport report = backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 0L, 1700000001000L, null));

        BacktestService.StrategyCompare compare = report.strategies().get(0);
        Assertions.assertFalse(compare.comparable());
        Assertions.assertTrue(report.notes().stream()
                .anyMatch(n -> n.code().equals("prodStrategyNotReplayed")
                        && n.args().get(0).contains("旧策略")));
    }

    @Test
    @DisplayName("上限截断：limit 小于窗口总量 → truncated + 采样数提示")
    void truncation() throws IOException {
        List<String> docs = List.of(doc("pass", null), doc("pass", null), doc("pass", null));
        when(searchService.count(eq("source-guid"), any(), isNull())).thenReturn(3L);
        when(searchService.searchAfter(eq("source-guid"), any(), isNull(), anyInt()))
                .thenReturn(new SearchEngineService.SearchAfterPage(docs, null));
        when(executorRegistry.get(StrategyType.RULE_SET)).thenReturn(sandboxExecutor());

        BacktestService.BacktestReport report = backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 0L, 1700000001000L, 2));

        Assertions.assertEquals(2, report.sampled());
        Assertions.assertEquals(3, report.total());
        Assertions.assertTrue(report.truncated());
        Assertions.assertTrue(report.notes().stream().anyMatch(n -> n.code().equals("truncated")));
    }

    @Test
    @DisplayName("字段字典差异：副本新增字段在事件源缺失 → fieldMissingInSource 提示")
    void fieldDictionaryDiff() throws IOException {
        FieldVO sourceField = new FieldVO();
        sourceField.setFieldName("amount");
        sourceField.setFieldType("LONG");
        FieldVO targetOnly = new FieldVO();
        targetOnly.setFieldName("newField");
        targetOnly.setFieldType("STRING");
        when(fieldService.listField(1L)).thenReturn(List.of(sourceField));
        when(fieldService.listField(2L)).thenReturn(List.of(sourceField, targetOnly));
        stubPages(List.of());

        BacktestService.BacktestReport report = backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 0L, 1700000001000L, null));

        Assertions.assertEquals(0, report.sampled());
        Assertions.assertTrue(report.notes().stream()
                .anyMatch(n -> n.code().equals("fieldMissingInSource") && n.args().get(0).contains("newField")));
    }

    @Test
    @DisplayName("单策略异常隔离：执行器抛错跳过该次，不影响整体与生产对照")
    void strategyErrorIsolation() throws IOException {
        stubPages(List.of(doc("reject", "老规则")));
        AtomicInteger calls = new AtomicInteger();
        when(executorRegistry.get(StrategyType.RULE_SET)).thenReturn(new StrategyExecutor() {
            @Override
            public StrategyType type() {
                return StrategyType.RULE_SET;
            }

            @Override
            public StrategyOutcome execute(StrategyVO s, Map<String, Map<String, ?>> data, Map<String, ?> lists) {
                if (calls.getAndIncrement() == 0) {
                    throw new IllegalStateException("boom");
                }
                return sandboxExecutor().execute(s, data, lists);
            }
        });

        BacktestService.BacktestReport report = backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 0L, 1700000001000L, null));

        Assertions.assertEquals(1, report.sampled());
        Assertions.assertEquals(0, report.strategies().get(0).sand().total()); // 沙箱无累计（首事件异常）
        Assertions.assertEquals(1, report.strategies().get(0).prod().reject());
        Assertions.assertTrue(report.notes().stream().anyMatch(n -> n.code().equals("strategyErrors")));
    }

    @Test
    @DisplayName("参数校验：时间窗非法 / 事件源=配置源自对比提示 / 索引不存在")
    void validation() {
        Assertions.assertThrows(IllegalArgumentException.class, () -> backtestService.backtest(
                new BacktestService.BacktestRequest(1L, 2L, 100L, 100L, null)));
        Assertions.assertThrows(IllegalArgumentException.class, () -> backtestService.backtest(
                new BacktestService.BacktestRequest(null, 2L, 0L, 1L, null)));
        Assertions.assertThrows(IllegalArgumentException.class, () -> backtestService.backtest(
                new BacktestService.BacktestRequest(99L, 2L, 0L, 1L, null)));
    }
}
