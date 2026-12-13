package com.pgmmers.radar.test;

import com.pgmmers.radar.service.impl.model.BaseLocalCacheService;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * L1 纯单测（v7.2）：BaseLocalCacheService 的 FutureTask 等待通道语义——
 * 同 key 并发冷加载只触发一次 query（其余等待者共享结果）；invalidate 后可重载；
 * 加载异常向上传播。
 *
 * <p>背景：Caffeine 原生加载路径同 key 等待经 ConcurrentHashMap.computeIfAbsent 的
 * synchronized，虚拟线程下 pin carrier（v7.2 基准实测 2C 冷缓存 8 并发整机 wedge）；
 * 死锁本身依赖 JVM carrier 数无法在单测稳定复现，此处固化修复后的并发语义。</p>
 */
public class BaseCacheConcurrencyTest {

    /** 慢加载桩：加载耗时 300ms，计数触发次数。 */
    static final class SlowService extends BaseLocalCacheService {
        final AtomicInteger loads = new AtomicInteger();

        @Override
        public Object query(Long key) {
            loads.incrementAndGet();
            try {
                Thread.sleep(300);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return "value-" + key;
        }

        @Override
        public void onMessage(String channel, String message) {
            // 测试桩：不订阅
        }
    }

    @Test
    @DisplayName("同 key 并发冷加载：只触发一次 query，全员拿到同一结果")
    void concurrentColdLoadSingleQuery() throws Exception {
        SlowService service = new SlowService();
        int threads = 16;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Object>> futures = new CopyOnWriteArrayList<>();
        for (int i = 0; i < threads; i++) {
            futures.add(pool.submit(() -> {
                start.await();
                return service.getByCache(42L);
            }));
        }
        start.countDown();
        for (Future<Object> f : futures) {
            Assertions.assertEquals("value-42", f.get(10, TimeUnit.SECONDS));
        }
        pool.shutdownNow();
        Assertions.assertEquals(1, service.loads.get(), "并发冷加载应只触发一次 query");
    }

    @Test
    @DisplayName("invalidate 后重新加载拿到新值")
    void reloadAfterInvalidate() {
        SlowService service = new SlowService();
        Assertions.assertEquals("value-7", service.getByCache(7L));
        service.invalidateCache(7L);
        Assertions.assertEquals("value-7", service.getByCache(7L));
        Assertions.assertEquals(2, service.loads.get());
    }

    @Test
    @DisplayName("加载异常向上传播（对齐原 Caffeine 行为），下次调用可重试")
    void loadExceptionPropagatesThenRetriable() {
        AtomicInteger attempts = new AtomicInteger();
        BaseLocalCacheService flaky = new BaseLocalCacheService() {
            @Override
            public Object query(Long key) {
                if (attempts.incrementAndGet() == 1) {
                    throw new IllegalStateException("boom");
                }
                return "ok";
            }

            @Override
            public void onMessage(String channel, String message) {
                // 测试桩：不订阅
            }
        };
        Assertions.assertThrows(IllegalStateException.class, () -> flaky.getByCache(9L));
        Assertions.assertEquals("ok", flaky.getByCache(9L));
    }
}
