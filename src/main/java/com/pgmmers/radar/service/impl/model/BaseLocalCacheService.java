package com.pgmmers.radar.service.impl.model;

import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.LoadingCache;
import com.pgmmers.radar.service.cache.SubscribeHandle;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 围绕规则模型的缓存服务。
 *
 * <p>v7.2 并发语义修复：同 key 冷加载的等待通道改为 {@link FutureTask}。Caffeine 加载路径
 * 内部经 ConcurrentHashMap.computeIfAbsent，同 key 后到线程会 block 在 bucket 的
 * synchronized 上——JDK 21 虚拟线程下 monitor 等待 <b>pin 住 carrier</b>（JEP 491 至
 * JDK 24 方解除）。当等待并发数超过 carrier 数（=CPU 核）时，真正的加载线程永远排不上
 * carrier，形成整机 wedge（v7.2 基准实测：2C 环境，场景冷缓存 + 8 并发上传即 100% 卡死，
 * 连 shutdown/JFR 都无法执行）。FutureTask 下等待方走 {@code Future.get()}
 * （LockSupport.park，虚拟线程 unmount 不 pin），加载方始终有 carrier 可跑完并唤醒全员。</p>
 */
public abstract class BaseLocalCacheService implements SubscribeHandle {

    private static final Logger logger = LoggerFactory.getLogger(BaseLocalCacheService.class);
    protected LoadingCache<Long, Object> localCache = Caffeine
            .newBuilder()
            .maximumSize(64)
            .expireAfterAccess(Duration.ofHours(1))
            .build(this::query);

    /** 同 key 并发加载的等待通道：key → 进行中的加载任务（putIfAbsent 抢加载权，run 在锁外执行）。 */
    private final ConcurrentMap<Long, FutureTask<Object>> loading = new ConcurrentHashMap<>();

    public Object query(Long key) {
        logger.error("query is not implements,check!");
        return null;
    }

    public Object getByCache(Long key) {
        // 命中直取（绝大多数请求路径，无竞争）
        Object cached = localCache.getIfPresent(key);
        if (cached != null) {
            return cached;
        }
        FutureTask<Object> mine = new FutureTask<>(() -> localCache.get(key));
        FutureTask<Object> prev = loading.putIfAbsent(key, mine);
        FutureTask<Object> task = prev != null ? prev : mine;
        if (prev == null) {
            // 抢到加载权：锁外执行（Caffeine loader 本体，单线程进入无同 key 竞争）
            mine.run();
        }
        try {
            return task.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            logger.warn("cache load interrupted, key={}", key);
            return null;
        } catch (ExecutionException e) {
            // 与原 Caffeine 行为对齐：加载失败向上抛（由引擎单事件异常隔离兜底）
            throw new IllegalStateException("cache load failed, key=" + key, e.getCause());
        } finally {
            loading.remove(key, task);
        }
    }

    public void invalidateCache(Long key) {
        localCache.invalidate(key);
    }

}
