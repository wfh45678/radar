package com.pgmmers.radar.service.impl;

import co.elastic.clients.elasticsearch.ElasticsearchClient;
import co.elastic.clients.json.JsonData;
import com.pgmmers.radar.model.entity.ScenarioPO;
import com.pgmmers.radar.mapper.ScenarioMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * ES 决策日志保留期任务（v7.4 安全卫生）：按场景索引、以事件参考时间
 * {@code fields.<referenceDate>} 为口径清理过期决策日志。
 *
 * <p>`sys.conf.es-retention-days` 缺省 0 = 关闭（不默认删任何数据，升级零感知）；
 * &gt;0 时每日执行一次 deleteByQuery（ES 内部分批，refresh=false 避免打挂 ES），
 * 任务幂等可重跑。与引擎调用异步旁路无关，失败只告警不影响决策链路。
 * Mongo 侧容量治理建议见 docs/operations.md（本服务不涉及 Mongo）。</p>
 *
 * @since 7.4.0
 */
@Service
public class EsRetentionService {

    private static final Logger logger = LoggerFactory.getLogger(EsRetentionService.class);

    @Value("${sys.conf.es-retention-days:0}")
    private int retentionDays;

    @Autowired
    private ElasticsearchClient esClient;

    @Autowired
    private ScenarioMapper scenarioMapper;

    private final ScheduledExecutorService scheduler =
            Executors.newSingleThreadScheduledExecutor(r -> {
                Thread t = new Thread(r, "es-retention");
                t.setDaemon(true);
                return t;
            });

    @PostConstruct
    public void schedule() {
        if (retentionDays <= 0) {
            logger.info("es retention disabled (sys.conf.es-retention-days=0)");
            return;
        }
        // 启动 60s 后首轮，之后每 24h 一次（错开应用启动高峰）
        scheduler.scheduleWithFixedDelay(this::runSafe, 60, 24, TimeUnit.HOURS);
        logger.info("es retention scheduled: {} days", retentionDays);
    }

    @PreDestroy
    public void shutdown() {
        scheduler.shutdownNow();
    }

    /** 供测试/运维手动触发（异常隔离，不向上抛）。 */
    public void runSafe() {
        try {
            runOnce();
        } catch (Exception e) {
            logger.warn("es retention run failed: {}", e.getMessage());
        }
    }

    /** 遍历场景索引按参考时间清理（单场景失败不影响其余；幂等可重跑）。 */
    void runOnce() throws Exception {
        List<ScenarioPO> scenarios = scenarioMapper.selectList(null);
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(retentionDays);
        int cleaned = 0;
        for (ScenarioPO scenario : scenarios) {
            String index = scenario.getGuid() == null ? null : scenario.getGuid().toLowerCase();
            String refDate = scenario.getReferenceDate();
            if (index == null || index.isBlank() || refDate == null || refDate.isBlank()) {
                continue;
            }
            try {
                var result = esClient.deleteByQuery(d -> d.index(index)
                        .query(q -> q.range(r -> r.untyped(u -> u.field("fields." + refDate)
                                .lt(JsonData.of(cutoff)))))
                        .maxDocs(5000L)
                        .refresh(false));
                long deleted = result.deleted() == null ? 0 : result.deleted();
                if (deleted > 0) {
                    cleaned += deleted;
                    logger.info("es retention: index={} deleted={}", index, deleted);
                }
            } catch (Exception e) {
                logger.warn("es retention failed for index {}: {}", index, e.getMessage());
            }
        }
        logger.info("es retention done: retentionDays={}, totalDeleted={}", retentionDays, cleaned);
    }
}
