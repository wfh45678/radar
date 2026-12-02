package com.pgmmers.radar.test;

import co.elastic.clients.elasticsearch._types.aggregations.Aggregate;
import co.elastic.clients.elasticsearch._types.aggregations.StringTermsBucket;
import co.elastic.clients.elasticsearch.core.SearchResponse;
import co.elastic.clients.elasticsearch.core.search.Hit;
import co.elastic.clients.elasticsearch.core.search.HitsMetadata;
import co.elastic.clients.elasticsearch.core.search.TotalHits;
import co.elastic.clients.elasticsearch.core.search.TotalHitsRelation;
import co.elastic.clients.json.JsonData;
import com.pgmmers.radar.service.impl.search.SearchEngineServiceImpl;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * L1 纯单测（v6.1 T4）：termsCounts 的响应解析（parseTermsCounts）——
 * 用真实构造的 SearchResponse（builder 完整必填属性），不 mock ES 客户端。
 * 模式沿袭 FilterCountsParsingTest。
 */
public class TermsCountsParsingTest {

    private final SearchEngineServiceImpl service = new SearchEngineServiceImpl();

    private SearchResponse<JsonData> responseWithTermsAgg(List<StringTermsBucket> buckets) {
        var totalHits = TotalHits.of(t -> t.value(10).relation(TotalHitsRelation.Eq));
        var hitsMeta = HitsMetadata.<JsonData>of(h -> h
                .hits(java.util.Collections.<Hit<JsonData>>emptyList())
                .total(totalHits));
        return SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(hitsMeta)
                    .aggregations("terms", a -> a.sterms(t -> t.buckets(bb -> bb.array(buckets))));
            return b;
        });
    }

    @Test
    @DisplayName("terms 聚合：keyword 桶名 → docCount（决策分布 pass/review/reject）")
    void parsesTermsBuckets() {
        Map<String, Long> counts = service.parseTermsCounts(responseWithTermsAgg(List.of(
                StringTermsBucket.of(b -> b.key("pass").docCount(60)),
                StringTermsBucket.of(b -> b.key("review").docCount(25)),
                StringTermsBucket.of(b -> b.key("reject").docCount(15)))));
        assertEquals(3, counts.size());
        assertEquals(60L, counts.get("pass"));
        assertEquals(25L, counts.get("review"));
        assertEquals(15L, counts.get("reject"));
    }

    @Test
    @DisplayName("空 terms 桶：返回空 Map（无数据窗口）")
    void emptyTermsBuckets() {
        Map<String, Long> counts = service.parseTermsCounts(
                responseWithTermsAgg(java.util.Collections.emptyList()));
        assertTrue(counts.isEmpty());
    }

    @Test
    @DisplayName("非 terms 聚合桶忽略")
    void ignoresNonTermsAggs() {
        var totalHits = TotalHits.of(t -> t.value(0).relation(TotalHitsRelation.Eq));
        var hitsMeta = HitsMetadata.<JsonData>of(h -> h
                .hits(java.util.Collections.<Hit<JsonData>>emptyList()).total(totalHits));
        SearchResponse<JsonData> response = SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(hitsMeta)
                    .aggregations("someFilter", a -> a.filter(f -> f.docCount(9)));
            return b;
        });
        assertTrue(service.parseTermsCounts(response).isEmpty());
    }
}
