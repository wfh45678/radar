package com.pgmmers.radar.service.search;

import co.elastic.clients.elasticsearch._types.query_dsl.Query;

import java.io.IOException;
import java.util.List;
import java.util.Map;

/**
 * 风险事后数据搜索服务（ES 8，elasticsearch-java 客户端），用于事后分析。
 * v5.2 ES 8 升级：接口不再泄漏 7.x RestHighLevelClient 类型，
 * 查询构造统一使用 co.elastic.clients {@link Query} DSL（调用方经 Query.of 构建）。
 */
public interface SearchEngineService {

    /**
     * 事件检索分页（queryMap/filterMap 形态：entityId/fields 术语 + 时间范围）。
     */
    SearchResult search(String index, Map<String, Object> queryMap, Map<String, Object> filterMap,
                        Integer offset, Integer limit) throws IOException;

    /**
     * 事件检索分页（DSL Query 直传 + post filter）。
     */
    SearchResult search(String index, Query query, Query filter, Integer offset, Integer limit) throws IOException;

    /**
     * 命中计数（post filter 语义经 search size=0 保留）。
     */
    long count(String index, Query query, Query filter) throws IOException;

    /**
     * 批量过滤计数（v5.2.2）：单次 search size=0 请求内，每个命名 filter 聚合
     * 返回各自的 docCount——取代逐项 count 的 N 次网络往返（N 个命名桶 1 次往返）。
     *
     * @param index        索引名
     * @param namedFilters 聚合名 → filter Query（如 rule_101 → term(hitsDetail.s.rule_101.key, 101)）
     * @param postFilter   共享 post filter（如时间范围，作用于全部命名桶）
     * @return 聚合名 → docCount
     */
    Map<String, Long> filterCounts(String index, Map<String, Query> namedFilters, Query postFilter) throws IOException;

    /**
     * 词条分布计数（v6.1 异因分析）：keyword 字段 terms 聚合 → 桶名 → docCount
     * （如 strategies.&lt;name&gt;.risk 决策分布、fields.&lt;x&gt; 值分布）。size 固定 10，
     * 按 docCount 降序（ES 默认）；query 为作用域过滤（如时间范围），可空。
     */
    Map<String, Long> termsCounts(String index, String field, Query query) throws IOException;

    /** 聚合规格（v6.2 特征分布监控）：字段 + 聚合类型。 */
    enum AggKind { TERMS, AVG, P95 }

    record AggSpec(String field, AggKind kind) {
    }

    /**
     * 多聚合合并（v6.2 特征分布监控）：单次 search size=0 内挂 N 个聚合
     * （TERMS→keyword 桶名→docCount；AVG→stats 的 avg/min/max/count/sum；
     * P95→percentiles 的 "95.0"→值），返回 聚合名 → (键 → 值)。
     * 请求次数与监控项数无关（对比双窗共 2 次）。
     */
    Map<String, Map<String, Double>> multiAgg(String index, Map<String, AggSpec> specs, Query query)
            throws IOException;

    boolean indexExist(String index) throws IOException;

    boolean createIndex(String index, String indexAlias, String jsonMapping) throws IOException;

    void deleteIndex(String index) throws IOException;

    /** search_after 分页结果（v7.1 策略回测）：sources 为文档 _source JSON 串；nextAfter 为下一页游标，null 表示取尽。 */
    record SearchAfterPage(List<String> sources, List<Long> nextAfter) {
    }

    /**
     * search_after 游标分页（v7.1 策略回测）：_doc 升序稳定翻页，规避 from/size 深分页性能塌陷。
     * query 为主查询（如时间窗 range）；after 传上一页返回的游标（首页传 null）。
     */
    SearchAfterPage searchAfter(String index, Query query, List<Long> after, int size) throws IOException;
}
