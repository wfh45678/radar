package radarsdk

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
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
