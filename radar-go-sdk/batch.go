package radarsdk

import (
	"fmt"
	"sync"
)

// BatchItem is one event in a batch (reqID auto-generated when empty).
type BatchItem struct {
	GUID  string
	Event map[string]any
	ReqID string
}

// BatchResult is aligned with the input order; failed items are *APIError / *ConnectionError etc.
type BatchResult struct {
	Results []any // *DecisionResult on success, error on failure
	OKCount int
	ErrCount int
	ElapsedSeconds float64
}

// Errors returns failed items with their input index.
func (b *BatchResult) Errors() [](struct {
	Index int
	Err   error
}) {
	out := [](struct{ Index int; Err error }){}
	for i, r := range b.Results {
		if err, ok := r.(error); ok {
			out = append(out, struct {
				Index int
				Err   error
			}{i, err})
		}
	}
	return out
}

// DecideBatch submits a batch of events concurrently (worker pool, order-preserving).
func DecideBatch(client *Client, items []BatchItem, maxWorkers int) *BatchResult {
	if maxWorkers < 1 {
		maxWorkers = 1
	}
	result := &BatchResult{Results: make([]any, len(items))}
	if len(items) == 0 {
		return result
	}
	start := monotonic()
	var wg sync.WaitGroup
	sem := make(chan struct{}, maxWorkers)
	for i, item := range items {
		wg.Add(1)
		go func(idx int, it BatchItem) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			reqID := it.ReqID
			if reqID == "" {
				reqID = newReqID()
			}
			decision, err := client.decide(it.GUID, it.Event, reqID)
			if err != nil {
				result.Results[idx] = err
				result.ErrCount++
				return
			}
			result.Results[idx] = decision
			result.OKCount++
		}(i, item)
	}
	wg.Wait()
	result.ElapsedSeconds = monotonic() - start
	return result
}

// Benchmark is a simple load helper reusing the batch channel.
func Benchmark(client *Client, guid string, event map[string]any, total int, maxWorkers int) *BenchmarkReport {
	items := make([]BatchItem, total)
	for i := range items {
		items[i] = BatchItem{GUID: guid, Event: event}
	}
	batch := DecideBatch(client, items, maxWorkers)
	var sum float64
	var count int
	for _, r := range batch.Results {
		if d, ok := r.(*DecisionResult); ok {
			rt := d.RespTimes()
			if rt != nil {
				f, _ := rt["features"].(float64)
				s, _ := rt["strategies"].(float64)
				sum += f + s
				count++
			}
		}
	}
	avg := 0.0
	if count > 0 {
		avg = sum / float64(count)
	}
	qps := 0.0
	if batch.ElapsedSeconds > 0 {
		qps = float64(total) / batch.ElapsedSeconds
	}
	return &BenchmarkReport{
		Total: total, OK: batch.OKCount, Errors: batch.ErrCount,
		ElapsedSeconds: batch.ElapsedSeconds, QPS: qps, AvgLatencyMs: avg,
	}
}

// BenchmarkReport is a simple load summary (avg latency in engine-reported ms).
type BenchmarkReport struct {
	Total          int
	OK             int
	Errors         int
	ElapsedSeconds float64
	QPS            float64
	AvgLatencyMs   float64
}

// Summary renders the one-line report.
func (r *BenchmarkReport) Summary() string {
	return fmt.Sprintf("total=%d ok=%d errors=%d elapsed=%.2fs qps=%.1f avgEngineLatencyMs=%.0f",
		r.Total, r.OK, r.Errors, r.ElapsedSeconds, r.QPS, r.AvgLatencyMs)
}
