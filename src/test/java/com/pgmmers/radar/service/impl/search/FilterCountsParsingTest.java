package com.pgmmers.radar.service.impl.search;

import co.elastic.clients.elasticsearch._types.aggregations.Aggregate;
import co.elastic.clients.elasticsearch.core.SearchResponse;
import co.elastic.clients.elasticsearch.core.search.Hit;
import co.elastic.clients.elasticsearch.core.search.HitsMetadata;
import co.elastic.clients.elasticsearch.core.search.TotalHits;
import co.elastic.clients.elasticsearch.core.search.TotalHitsRelation;
import co.elastic.clients.json.JsonData;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * L1 纯单测：filterCounts 的响应解析（parseFilterCounts）——
 * 用真实构造的 SearchResponse（builder 完整必填属性），不 mock ES 客户端。
 */
public class FilterCountsParsingTest {

    private final SearchEngineServiceImpl service = new SearchEngineServiceImpl();

    private SearchResponse<JsonData> responseWithFilterAggs(Map<String, Long> docCounts) {
        long total = docCounts.values().stream().mapToLong(Long::longValue).sum();
        var totalHits = TotalHits.of(t -> t.value(total).relation(TotalHitsRelation.Eq));
        var hitsMeta = HitsMetadata.<JsonData>of(h -> h
                .hits(java.util.Collections.<Hit<JsonData>>emptyList())
                .total(totalHits));
        return SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(hitsMeta);
            docCounts.forEach((name, count) -> b.aggregations(name,
                    a -> a.filter(f -> f.docCount(count))));
            return b;
        });
    }

    @Test
    @DisplayName("多命名 filter 聚合：解析全部 docCount")
    void parsesAllFilterAggs() {
        Map<String, Long> docCounts = new java.util.LinkedHashMap<>();
        docCounts.put("rule_101", 5L);
        docCounts.put("rule_102", 0L);
        Map<String, Long> counts = service.parseFilterCounts(responseWithFilterAggs(docCounts));
        assertEquals(2, counts.size());
        assertEquals(5L, counts.get("rule_101"));
        assertEquals(0L, counts.get("rule_102"));
    }

    @Test
    @DisplayName("无聚合：返回空 Map")
    void emptyAggs() {
        Map<String, Long> counts = service.parseFilterCounts(responseWithFilterAggs(Map.of()));
        assertTrue(counts.isEmpty());
    }


}
