package com.pgmmers.radar.test;

import com.pgmmers.radar.service.impl.ai.AnomalyAnalysisServiceImpl;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.Map;

/**
 * L1 纯单测（v6.1 T4）：异因分析通过率对比纯函数边界（零基数/正常/Δ方向）。
 */
public class AnomalyPassRateTest {

    private Map<String, Long> dist(long pass, long review, long reject) {
        Map<String, Long> d = new HashMap<>();
        d.put("pass", pass);
        d.put("review", review);
        d.put("reject", reject);
        return d;
    }

    @Test
    @DisplayName("通过率 = pass 占比；零基数返回 null（无数据）")
    public void passRateBasics() {
        Assertions.assertEquals(0.5, AnomalyAnalysisServiceImpl.passRateOf(dist(50, 30, 20)));
        Assertions.assertEquals(1.0, AnomalyAnalysisServiceImpl.passRateOf(dist(10, 0, 0)));
        Assertions.assertNull(AnomalyAnalysisServiceImpl.passRateOf(dist(0, 0, 0)));
    }

    @Test
    @DisplayName("Δ通过率：任一侧零基数返回 null；方向随近端-基线")
    public void deltaBasics() {
        Assertions.assertEquals(0.1, AnomalyAnalysisServiceImpl.deltaPassRate(dist(60, 20, 20), dist(50, 30, 20)), 1e-9);
        Assertions.assertEquals(-0.1, AnomalyAnalysisServiceImpl.deltaPassRate(dist(40, 30, 30), dist(50, 30, 20)), 1e-9);
        Assertions.assertNull(AnomalyAnalysisServiceImpl.deltaPassRate(dist(0, 0, 0), dist(50, 30, 20)));
        Assertions.assertNull(AnomalyAnalysisServiceImpl.deltaPassRate(dist(50, 30, 20), dist(0, 0, 0)));
    }
}
