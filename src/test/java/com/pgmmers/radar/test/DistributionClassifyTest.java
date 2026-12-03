package com.pgmmers.radar.test;

import com.pgmmers.radar.service.ai.DistributionWatchService.WatchSignalItem;
import com.pgmmers.radar.service.impl.ai.DistributionWatchServiceImpl;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * L1 纯单测（v6.2）：特征分布监控四类信号判定边界——
 * 占比突变（阈值/小基数防护）、新增高频值（高基数主形态）、数值均值/P95 漂移、零基数不判定。
 */
public class DistributionClassifyTest {

    private Map<String, Double> dist(Object... kv) {
        Map<String, Double> d = new HashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) {
            d.put((String) kv[i], (Double) kv[i + 1]);
        }
        return d;
    }

    // ===== classifyEnum =====

    @Test
    @DisplayName("新增高频值：基线未出现 + 近端 ≥ minCount（高基数主形态）")
    public void newValueSignal() {
        List<WatchSignalItem> items = DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "deviceId",
                dist("new_device_1", 80.0, "others", 20.0),
                dist("old_device_a", 100.0),
                0.2, 50);
        Assertions.assertEquals(1, items.size());
        Assertions.assertEquals(WatchSignalItem.SIGNAL_NEW_VALUE, items.get(0).signal());
        Assertions.assertEquals("new_device_1", items.get(0).value());
    }

    @Test
    @DisplayName("新增值近端计数低于 minCount 不报（其余值未达占比突变）")
    public void newValueBelowMinCount() {
        List<WatchSignalItem> items = DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "deviceId",
                dist("new_device_1", 30.0, "others", 70.0),
                dist("old_device_a", 100.0),
                0.2, 80);
        Assertions.assertTrue(items.isEmpty());
    }

    @Test
    @DisplayName("占比突变：Δ占比 ≥ 0.2 且基线计数 ≥ minCount；取偏移最大值")
    public void shareShiftSignal() {
        List<WatchSignalItem> items = DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "os",
                dist("ios", 900.0, "android", 50.0, "win", 50.0),
                dist("ios", 500.0, "android", 100.0, "win", 400.0),
                0.2, 50);
        Assertions.assertEquals(1, items.size());
        Assertions.assertEquals(WatchSignalItem.SIGNAL_SHARE_SHIFT, items.get(0).signal());
        Assertions.assertEquals("ios", items.get(0).value());
        Assertions.assertEquals(0.9, items.get(0).recentRate(), 1e-9);
        Assertions.assertEquals(0.5, items.get(0).baselineRate(), 1e-9);
    }

    @Test
    @DisplayName("占比突变：基线计数 < minCount（该值）不报；Δ占比不足不报")
    public void shareShiftGuards() {
        // ios 基线 40 < 50 被跳过；android 不在近端 → 无迭代项 → 空
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "os",
                dist("ios", 100.0),
                dist("ios", 40.0, "android", 960.0),
                0.2, 50).isEmpty());
        // Δ占比不足：ios 0.6 vs 0.5、android 0.4 vs 0.5 均 < 0.2
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "os",
                dist("ios", 600.0, "android", 400.0),
                dist("ios", 500.0, "android", 500.0),
                0.2, 50).isEmpty());
    }

    @Test
    @DisplayName("任一窗口零基数（无事件）：不判定")
    public void zeroTotal() {
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "os", Map.of(), dist("ios", 100.0), 0.2, 50).isEmpty());
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyEnum(
                "FIELD", "os", dist("ios", 100.0), Map.of(), 0.2, 50).isEmpty());
    }

    // ===== classifyNumeric =====

    @Test
    @DisplayName("数值：均值漂移与 P95 漂移分别判定（均超阈值出两条）")
    public void numericBothSignals() {
        List<WatchSignalItem> items = DistributionWatchServiceImpl.classifyNumeric(
                "FIELD", "amount", 900.0, 500.0, 4000.0, 1000.0, 0.2, 50);
        Assertions.assertEquals(2, items.size());
        Assertions.assertEquals(WatchSignalItem.SIGNAL_AVG_SHIFT, items.get(0).signal());
        Assertions.assertEquals(WatchSignalItem.SIGNAL_P95_SHIFT, items.get(1).signal());
    }

    @Test
    @DisplayName("数值：变化率不足不报")
    public void numericBelowThreshold() {
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyNumeric(
                "FIELD", "amount", 550.0, 500.0, 1100.0, 1000.0, 0.2, 50).isEmpty());
    }

    @Test
    @DisplayName("数值：基线为 0 或无数据（null）不判定")
    public void numericNoDataGuards() {
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyNumeric(
                "FIELD", "amount", 900.0, 0.0, 4000.0, 0.0, 0.2, 50).isEmpty());
        Assertions.assertTrue(DistributionWatchServiceImpl.classifyNumeric(
                "FIELD", "amount", null, 500.0, null, 1000.0, 0.2, 50).isEmpty());
    }
}
