package com.pgmmers.radar.test;

import com.pgmmers.radar.model.entity.RulePO;
import com.pgmmers.radar.service.ai.RuleHealthCheckService.HealthItem;
import com.pgmmers.radar.service.impl.ai.RuleHealthCheckServiceImpl;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * L1 纯单测（v6.0 T3）：规则健康巡检三类判定边界
 * （classify 纯函数——僵尸/新规则/骤降/小基数防护/正常）。
 */
public class RuleHealthClassifyTest {

    private RulePO rule(long id) {
        RulePO po = new RulePO();
        po.setId(id);
        po.setLabel("规则" + id);
        return po;
    }

    @Test
    @DisplayName("窗口零命中 + 老规则 → 僵尸规则")
    public void zombie() {
        HealthItem item = RuleHealthCheckServiceImpl.classify(rule(1), "s1", 0, 0, 0.5, 50, false);
        Assertions.assertEquals(HealthItem.TYPE_ZOMBIE, item.type());
        Assertions.assertEquals(0, item.recentHits());
    }

    @Test
    @DisplayName("窗口零命中 + 新规则 → 新规则未命中（INIT 未启用本就不执行，ACTIVE 才会进检查）")
    public void newRuleZeroHit() {
        HealthItem item = RuleHealthCheckServiceImpl.classify(rule(2), "s1", 0, 0, 0.5, 50, true);
        Assertions.assertEquals(HealthItem.TYPE_NEW, item.type());
    }

    @Test
    @DisplayName("骤降：基线 100 近端 20（降幅 0.8 ≥ 0.5）")
    public void drop() {
        HealthItem item = RuleHealthCheckServiceImpl.classify(rule(3), "s1", 20, 100, 0.5, 50, false);
        Assertions.assertEquals(HealthItem.TYPE_DROP, item.type());
        Assertions.assertEquals(100, item.baselineHits());
    }

    @Test
    @DisplayName("小基数防护：基线 30 < 50，即使降幅达标也不报")
    public void smallBaselineGuard() {
        Assertions.assertNull(RuleHealthCheckServiceImpl.classify(rule(4), "s1", 5, 30, 0.5, 50, false));
    }

    @Test
    @DisplayName("正常波动：基线 100 近端 60（降幅 0.4 < 0.5）不报")
    public void normalFluctuation() {
        Assertions.assertNull(RuleHealthCheckServiceImpl.classify(rule(5), "s1", 60, 100, 0.5, 50, false));
    }

    @Test
    @DisplayName("骤降临界：近端恰为基线一半报，高于一半不报")
    public void dropBoundary() {
        Assertions.assertNotNull(RuleHealthCheckServiceImpl.classify(rule(6), "s1", 50, 100, 0.5, 50, false));
        Assertions.assertNull(RuleHealthCheckServiceImpl.classify(rule(7), "s1", 51, 100, 0.5, 50, false));
    }
}
