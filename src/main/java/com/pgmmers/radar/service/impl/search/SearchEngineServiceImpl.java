package com.pgmmers.radar.service.impl.search;

import co.elastic.clients.elasticsearch.ElasticsearchClient;
import co.elastic.clients.elasticsearch._types.FieldValue;
import co.elastic.clients.elasticsearch._types.query_dsl.Query;
import co.elastic.clients.elasticsearch.core.SearchResponse;
import co.elastic.clients.json.JsonData;
import com.alibaba.fastjson2.JSON;
import com.pgmmers.radar.service.search.SearchEngineService;
import com.pgmmers.radar.service.search.SearchResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.io.StringReader;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 检索/建索引实现（v5.2 ES 8 升级）：elasticsearch-java 客户端 lambda DSL，
 * 替换已停止演进的 7.x RestHighLevelClient。结果以 JSON 字符串形态回传，
 * 下游 fastjson2 解析链路保持不变。
 */
@Service
public class SearchEngineServiceImpl implements SearchEngineService {

    private static final Logger logger = LoggerFactory.getLogger(SearchEngineServiceImpl.class);

    @Autowired
    private ElasticsearchClient client;

    @Override
    public SearchResult search(String index, Map<String, Object> queryMap, Map<String, Object> filterMap,
                               Integer offset, Integer limit) throws IOException {
        Query query = null;
        Query filter = null;
        if (queryMap != null) {
            Object entityId = queryMap.get("entityId");
            if (!StringUtils.isEmpty(entityId)) {
                String fieldName = "fields." + queryMap.get("entityName").toString();
                String value = entityId.toString();
                query = Query.of(q -> q.term(t -> t.field(fieldName).value(v -> v.stringValue(value))));
            }
        }
        if (filterMap != null) {
            Long beginTime = (Long) filterMap.get("beginTime");
            Long endTime = (Long) filterMap.get("endTime");
            String rangeField = "fields." + filterMap.get("refDate").toString();
            filter = Query.of(q -> q.range(r -> r.untyped(u -> u
                    .gte(JsonData.of(beginTime))
                    .lte(JsonData.of(endTime))
                    .field(rangeField))));
        }
        return search(index, query, filter, offset, limit);
    }

    @Override
    public SearchResult search(String index, Query query, Query filter, Integer offset, Integer limit)
            throws IOException {
        logger.debug("search, index={}, offset:{}, limit:{}", index, offset, limit);
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).from(offset).size(limit);
            if (query != null) {
                s.query(query);
            }
            if (filter != null) {
                s.postFilter(filter);
            }
            return s;
        }, JsonData.class);
        return toResult(response);
    }

    @Override
    public long count(String index, Query query, Query filter) throws IOException {
        // count API 不支持 post_filter，走 search size=0 保留过滤语义（与 7.x 行为一致）
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).size(0);
            if (query != null) {
                s.query(query);
            }
            if (filter != null) {
                s.postFilter(filter);
            }
            return s;
        }, JsonData.class);
        if (response.hits().total() != null) {
            return response.hits().total().value();
        }
        return 0L;
    }

    @Override
    public Map<String, Long> filterCounts(String index, Map<String, Query> namedFilters, Query postFilter)
            throws IOException {
        if (namedFilters == null || namedFilters.isEmpty()) {
            return Map.of();
        }
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).size(0);
            if (postFilter != null) {
                s.postFilter(postFilter);
            }
            namedFilters.forEach((aggName, filterQuery) ->
                    s.aggregations(aggName, a -> a.filter(filterQuery)));
            return s;
        }, JsonData.class);
        return parseFilterCounts(response);
    }

    /** 解析 filter 聚合响应（包内可见便于单测）：聚合名 → docCount；非 filter 桶忽略。 */
    Map<String, Long> parseFilterCounts(SearchResponse<JsonData> response) {
        Map<String, Long> counts = new java.util.HashMap<>();
        response.aggregations().forEach((aggName, aggregate) -> {
            if (aggregate.isFilter()) {
                counts.put(aggName, aggregate.filter().docCount());
            }
        });
        return counts;
    }

    @Override
    public Map<String, Long> termsCounts(String index, String field, Query query) throws IOException {
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).size(0);
            if (query != null) {
                s.query(query);
            }
            s.aggregations("terms", a -> a.terms(t -> t.field(field).size(10)));
            return s;
        }, JsonData.class);
        return parseTermsCounts(response);
    }

    /** 解析 terms 聚合响应（公开静态便于跨包单测）：keyword 桶名 → docCount；非 terms 桶忽略。 */
    public Map<String, Long> parseTermsCounts(SearchResponse<JsonData> response) {
        Map<String, Long> counts = new java.util.HashMap<>();
        response.aggregations().forEach((aggName, aggregate) -> {
            if (aggregate.isSterms()) {
                aggregate.sterms().buckets().array()
                        .forEach(b -> counts.put(b.key()._toJsonString(), b.docCount()));
            }
        });
        return counts;
    }

    @Override
    public Map<String, Map<String, Double>> multiAgg(String index, Map<String, AggSpec> specs, Query query)
            throws IOException {
        if (specs == null || specs.isEmpty()) {
            return Map.of();
        }
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).size(0);
            if (query != null) {
                s.query(query);
            }
            specs.forEach((name, spec) -> {
                switch (spec.kind()) {
                case TERMS -> s.aggregations(name, a -> a.terms(t -> t.field(spec.field()).size(10)));
                case AVG -> s.aggregations(name, a -> a.stats(st -> st.field(spec.field())));
                case P95 -> s.aggregations(name, a -> a.percentiles(p -> p.field(spec.field())));
                }
            });
            return s;
        }, JsonData.class);
        return parseMultiAgg(response);
    }

    /** 解析多聚合响应（公开静态便于跨包单测）：聚合名 → (键 → 值)；未知聚合类型忽略。 */
    public Map<String, Map<String, Double>> parseMultiAgg(SearchResponse<JsonData> response) {
        Map<String, Map<String, Double>> out = new java.util.HashMap<>();
        response.aggregations().forEach((aggName, aggregate) -> {
            if (aggregate.isSterms()) {
                Map<String, Double> buckets = new java.util.HashMap<>();
                aggregate.sterms().buckets().array()
                        .forEach(b -> buckets.put(b.key()._toJsonString(), (double) b.docCount()));
                out.put(aggName, buckets);
            } else if (aggregate.isStats()) {
                Map<String, Double> stats = new java.util.HashMap<>();
                stats.put("count", (double) aggregate.stats().count());
                stats.put("avg", aggregate.stats().avg());
                stats.put("min", aggregate.stats().min());
                stats.put("max", aggregate.stats().max());
                out.put(aggName, stats);
            } else if (aggregate.isTdigestPercentiles()) {
                // percentiles 聚合默认 tdigest 变体：values().keyed() 为 Map<String,String>（"95.0"→"123.0"）
                out.put(aggName, stringsToDoubles(aggregate.tdigestPercentiles().values().keyed()));
            } else if (aggregate.isHdrPercentiles()) {
                out.put(aggName, stringsToDoubles(aggregate.hdrPercentiles().values().keyed()));
            }
        });
        return out;
    }

    /** 字符串数值 Map → Double Map（空窗 null 值与 Infinity/NaN 等空桶哨兵跳过）。 */
    private static Map<String, Double> stringsToDoubles(Map<String, String> keyed) {
        Map<String, Double> out = new java.util.HashMap<>();
        keyed.forEach((k, v) -> {
            // 空窗口时 ES 对无法计算的分位返回 JSON null（反序列化为 null 值而非 "NaN" 字符串），
            // Double.parseDouble(null) 会抛 NPE（内部调 String.trim）——先判空跳过
            if (v == null) {
                return;
            }
            try {
                double d = Double.parseDouble(v);
                if (!Double.isNaN(d) && !Double.isInfinite(d)) {
                    out.put(k, d);
                }
            } catch (NumberFormatException ignore) {
                // 非数值哨兵（如空桶 "NaN"）跳过
            }
        });
        return out;
    }

    @Override
    public boolean indexExist(String index) throws IOException {
        return client.indices().exists(e -> e.index(index)).value();
    }

    @Override
    public boolean createIndex(String index, String indexAlias, String jsonMapping) throws IOException {
        boolean exist = this.indexExist(index);
        if (exist) {
            // 先删后建（场景构建时全量重建 mapping，事件数据可由 Mongo 重建）
            this.deleteIndex(index);
        }
        client.indices().create(c -> c
                .index(index)
                .aliases(indexAlias, a -> a)
                .mappings(m -> m.withJson(new StringReader(jsonMapping))));
        return true;
    }

    @Override
    public void deleteIndex(String index) throws IOException {
        client.indices().delete(d -> d.index(index));
    }

    @Override
    public SearchAfterPage searchAfter(String index, Query query, List<Long> after, int size)
            throws IOException {
        logger.debug("searchAfter, index={}, size={}, after={}", index, size, after);
        SearchResponse<JsonData> response = client.search(s -> {
            s.index(index).size(size).sort(so -> so.field(f -> f.field("_doc")));
            if (query != null) {
                s.query(query);
            }
            if (after != null && !after.isEmpty()) {
                s.searchAfter(after.stream().map(FieldValue::of).toList());
            }
            return s;
        }, JsonData.class);
        List<co.elastic.clients.elasticsearch.core.search.Hit<JsonData>> hits = response.hits().hits();
        List<String> sources = new ArrayList<>(hits.size());
        for (var hit : hits) {
            JsonData source = hit.source();
            sources.add(source == null ? null : source.toJson().toString());
        }
        List<Long> next = null;
        if (!hits.isEmpty()) {
            List<FieldValue> sortValues = hits.get(hits.size() - 1).sort();
            if (sortValues != null && !sortValues.isEmpty()) {
                next = sortValues.stream().map(FieldValue::longValue).toList();
            }
        }
        return new SearchAfterPage(sources, next);
    }

    private SearchResult toResult(SearchResponse<JsonData> response) {
        long total = response.hits().total() != null ? response.hits().total().value() : 0;
        List<String> sources = new ArrayList<>();
        for (var hit : response.hits().hits()) {
            JsonData source = hit.source();
            sources.add(source == null ? null : source.toJson().toString());
        }
        return new SearchResult(total, sources);
    }
}
