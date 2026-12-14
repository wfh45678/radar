package com.pgmmers.radar.support;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.client.RestTemplate;

/**
 * S1 测试基建冒烟：验证四件套容器接线与 MySQL 种子脚本导入。
 * radar-init.sql（v2.0.0 全量基线）含 system 模型等种子数据，
 * 故 engine_scenario 计数 ≥ 1 即证明初始化脚本执行成功。
 */
class InfraSmokeTest extends AbstractIntegrationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private StringRedisTemplate stringRedisTemplate;

    @Test
    void mysqlSeedImported() {
        // admin 账号种子保留（登录依赖）；种子场景已移除（v7.4 起开箱场景走模板库一键创建）
        Integer userCount = jdbcTemplate.queryForObject("SELECT COUNT(1) FROM users", Integer.class);
        assertTrue(userCount != null && userCount >= 1, "users 应包含 admin 种子，实际: " + userCount);
        Integer scenarioCount = jdbcTemplate.queryForObject("SELECT COUNT(1) FROM engine_scenario", Integer.class);
        assertTrue(scenarioCount != null && scenarioCount == 0,
                "全新安装应为空场景（开箱场景走模板库），实际: " + scenarioCount);
    }

    @Test
    void redisPing() {
        String pong = stringRedisTemplate.execute((RedisCallback<String>) connection -> connection.ping());
        assertTrue("PONG".equalsIgnoreCase(pong));
    }

    @Test
    void esReachable() throws IOException {
        RestTemplate restTemplate = new RestTemplate();
        String clusterInfo = restTemplate.getForObject("http://" + es.getHttpHostAddress(), String.class);
        assertTrue(clusterInfo != null && clusterInfo.contains("You Know, for Search"),
                "ES 集群信息应可达，实际: " + clusterInfo);
    }
}
