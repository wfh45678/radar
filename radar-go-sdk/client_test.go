package radarsdk

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strconv"
	"sync"
	"testing"
	"time"
)

const goodDecision = `{"success":true,"msg":"","code":"100","data":{},
 "features":{"f1":42},"strategies":{"s1":{"risk":"reject","finalScore":83}},
 "hitsDetail":{"s1":[{"key":"R001","value":80,"desc":"大额交易"}]},
 "respTimes":{"features":12,"strategies":5}}`

func newTestClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)
	client, err := New(server.URL, WithTimeout(2e9), WithRetries(0))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return client
}

func TestDecideParsesDecision(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(goodDecision))
	})
	decision, err := client.Decide("g-1", map[string]any{"userId": "u1"}, "r-1")
	if err != nil {
		t.Fatalf("decide: %v", err)
	}
	if !decision.Success {
		t.Fatal("expected success")
	}
	rules := decision.HitRules()
	if len(rules) != 1 || rules[0].Key != "R001" || rules[0].Value != 80 {
		t.Fatalf("hit rules mismatch: %+v", rules)
	}
}

func TestBusinessFailureRaisesAPIError(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"success":false,"msg":"参数校验不通过","code":"100","data":{"amount":"必填"}}`))
	})
	_, err := client.Decide("g-1", map[string]any{}, "r-1")
	apiErr, ok := err.(*APIError)
	if !ok {
		t.Fatalf("expected *APIError, got %T: %v", err, err)
	}
	if apiErr.Msg != "参数校验不通过" {
		t.Fatalf("msg mismatch: %s", apiErr.Msg)
	}
}

func TestErrorClassification(t *testing.T) {
	calls := 0
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		calls++
		w.Header().Set("Content-Type", "application/json")
		switch calls {
		case 1:
			w.WriteHeader(401) // → AuthError
		case 2:
			w.WriteHeader(500) // → APIError
		default:
			w.Write([]byte("<html>gateway</html>")) // → ResponseError
		}
	})
	var authErr *AuthError
	var apiErr *APIError
	var respErr *ResponseError

	_, err := client.Decide("g", map[string]any{}, "r")
	if !errors.As(err, &authErr) {
		t.Fatalf("call1 expected *AuthError, got %v", err)
	}
	_, err = client.Decide("g", map[string]any{}, "r")
	if !errors.As(err, &apiErr) {
		t.Fatalf("call2 expected *APIError, got %v", err)
	}
	_, err = client.Decide("g", map[string]any{}, "r")
	if !errors.As(err, &respErr) {
		t.Fatalf("call3 expected *ResponseError, got %v", err)
	}
}

func TestSyncLabel(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"success":true,"data":{"id":1,"overwritten":false}}`))
	})
	data, err := client.SyncLabel("g-1", "E1", LabelFraudConfirmed, "人工核实", "case-system")
	if err != nil {
		t.Fatalf("syncLabel: %v", err)
	}
	if id, ok := data["id"].(float64); !ok || int(id) != 1 {
		t.Fatalf("data mismatch: %v", data)
	}
}

// ===== anti-replay headers (X-Timestamp / X-Nonce) =====

func TestAntiReplayHeadersAutoAttached(t *testing.T) {
	var mu sync.Mutex
	var timestamps, nonces []string
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		timestamps = append(timestamps, r.Header.Get("X-Timestamp"))
		nonces = append(nonces, r.Header.Get("X-Nonce"))
		mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(goodDecision))
	})
	for i := 0; i < 2; i++ {
		if _, err := client.Decide("g-1", map[string]any{}, "r"); err != nil {
			t.Fatalf("decide #%d: %v", i+1, err)
		}
	}
	now := time.Now().Unix()
	for i, ts := range timestamps {
		n, err := strconv.ParseInt(ts, 10, 64)
		if err != nil {
			t.Fatalf("X-Timestamp not epoch seconds on request #%d: %q", i+1, ts)
		}
		if d := n - now; d < -5 || d > 5 {
			t.Fatalf("X-Timestamp drift >5s on request #%d: %d", i+1, d)
		}
	}
	if nonces[0] == "" || nonces[0] == nonces[1] {
		t.Fatalf("nonce must be non-empty and differ between requests: %q vs %q", nonces[0], nonces[1])
	}
}

func TestAntiReplayUserHeadersWin(t *testing.T) {
	var gotTS, gotNonce string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotTS = r.Header.Get("X-Timestamp")
		gotNonce = r.Header.Get("X-Nonce")
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(goodDecision))
	}))
	t.Cleanup(server.Close)
	client, err := New(server.URL, WithTimeout(2e9), WithRetries(0),
		WithHeaders(map[string]string{"X-Timestamp": "1700000000", "X-Nonce": "user-nonce"}))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if _, err := client.Decide("g-1", map[string]any{}, "r"); err != nil {
		t.Fatalf("decide: %v", err)
	}
	if gotTS != "1700000000" || gotNonce != "user-nonce" {
		t.Fatalf("user same-name headers must win: ts=%q nonce=%q", gotTS, gotNonce)
	}
}

func TestAntiReplayNonceRegeneratedOnRetry(t *testing.T) {
	var mu sync.Mutex
	var nonces []string
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		nonces = append(nonces, r.Header.Get("X-Nonce"))
		calls++
		mu.Unlock()
		if calls == 1 {
			// First attempt: drop the connection without a response → the client
			// sees a non-timeout connection error → safe retry with a fresh nonce.
			conn, _, err := http.NewResponseController(w).Hijack()
			if err != nil {
				t.Errorf("hijack: %v", err)
				return
			}
			conn.Close()
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(goodDecision))
	}))
	t.Cleanup(server.Close)
	client, err := New(server.URL, WithTimeout(2e9), WithRetries(1))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	if _, err := client.Decide("g-1", map[string]any{}, "r"); err != nil {
		t.Fatalf("decide should succeed on retry: %v", err)
	}
	mu.Lock()
	defer mu.Unlock()
	if calls != 2 {
		t.Fatalf("expected 2 attempts (1 retry), got %d", calls)
	}
	if nonces[0] == nonces[1] {
		t.Fatal("nonce must be regenerated on retry")
	}
}
