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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * L1 纯单测（v6.2）：multiAgg 多聚合响应解析（terms/stats/percentiles 三形态，
 * 真 SearchResponse builder 构造；percentiles 为 keyed Map&lt;String,String&gt; 形态）。
 */
public class MultiAggParsingTest {

    private final SearchEngineServiceImpl service = new SearchEngineServiceImpl();

    private SearchResponse<JsonData> emptyResponse() {
        var totalHits = TotalHits.of(t -> t.value(0).relation(TotalHitsRelation.Eq));
        var hitsMeta = HitsMetadata.<JsonData>of(h -> h
                .hits(java.util.Collections.<Hit<JsonData>>emptyList()).total(totalHits));
        return SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(hitsMeta);
            return b;
        });
    }

    @Test
    @DisplayName("sterms 桶：keyword 桶名 → docCount")
    public void parseSterms() {
        SearchResponse<JsonData> response = SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(HitsMetadata.<JsonData>of(h -> h
                            .hits(java.util.Collections.<Hit<JsonData>>emptyList())
                            .total(TotalHits.of(t -> t.value(0).relation(TotalHitsRelation.Eq)))))
                    .aggregations("f_userIP", a -> a.sterms(t -> t.buckets(bb -> bb.array(List.of(
                            StringTermsBucket.of(x -> x.key("180.175.1.1").docCount(30)),
                            StringTermsBucket.of(x -> x.key("10.0.0.5").docCount(2)))))));
            return b;
        });
        Map<String, Map<String, Double>> out = service.parseMultiAgg(response);
        assertEquals(30.0, out.get("f_userIP").get("180.175.1.1"));
        assertEquals(2.0, out.get("f_userIP").get("10.0.0.5"));
    }

    @Test
    @DisplayName("stats 桶：avg/count/min/max")
    public void parseStats() {
        SearchResponse<JsonData> response = SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(HitsMetadata.<JsonData>of(h -> h
                            .hits(java.util.Collections.<Hit<JsonData>>emptyList())
                            .total(TotalHits.of(t -> t.value(0).relation(TotalHitsRelation.Eq)))))
                    .aggregations("f_amount__avg", a -> a.stats(s -> s.count(10).min(1).max(9).avg(5).sum(50)));
            return b;
        });
        Map<String, Map<String, Double>> out = service.parseMultiAgg(response);
        assertEquals(5.0, out.get("f_amount__avg").get("avg"));
        assertEquals(10.0, out.get("f_amount__avg").get("count"));
    }

    @Test
    @DisplayName("tdigest percentiles 桶：keyed Map<String,String> 解析（Infinity 哨兵跳过）")
    public void parsePercentilesKeyed() {
        SearchResponse<JsonData> response = SearchResponse.of(b -> {
            b.took(1).timedOut(false)
                    .shards(sh -> sh.total(1).successful(1).skipped(0).failed(0))
                    .hits(HitsMetadata.<JsonData>of(h -> h
                            .hits(java.util.Collections.<Hit<JsonData>>emptyList())
                            .total(TotalHits.of(t -> t.value(0).relation(TotalHitsRelation.Eq)))))
                    .aggregations("f_amount__p95", a -> a.tdigestPercentiles(t -> t.values(
                            co.elastic.clients.elasticsearch._types.aggregations.Percentiles.of(p -> p.keyed(
                                    Map.of("95.0", "123.5", "99.0", "NaN"))))));
            return b;
        });
        Map<String, Map<String, Double>> out = service.parseMultiAgg(response);
        assertEquals(123.5, out.get("f_amount__p95").get("95.0"));
        assertNull(out.get("f_amount__p95").get("99.0"), "NaN 哨兵应被跳过");
    }

    @Test
    @DisplayName("空响应：全部忽略返回空")
    public void emptyResponseOk() {
        assertTrue(service.parseMultiAgg(emptyResponse()).isEmpty());
    }
}
