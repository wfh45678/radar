// Package radarsdk is the official Go client for the Radar real-time risk
// decision engine. It covers the engine invocation side only (decide /
// getScore / syncStatus / syncLabel / batch); no admin APIs.
package radarsdk

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// Client is a synchronous Radar decision engine client.
// Retry semantics match the official Python SDK: only connection-setup
// failures are retried (request never reached the server); read timeouts are
// NOT retried (the event may have been persisted, avoiding duplicates).
//
// Every request automatically carries the anti-replay headers X-Timestamp
// (UTC epoch seconds) and X-Nonce (fresh per attempt). The server validates
// them only when radar.security.anti-replay.enabled is on; otherwise they are
// ignored, so unconditional attachment is harmless. User-supplied same-name
// headers take precedence.
type Client struct {
	baseURL string
	timeout time.Duration
	retries int
	headers map[string]string
	http    *http.Client
}

// Option configures the client.
type Option func(*Client)

// WithTimeout sets the per-request timeout (default 10s).
func WithTimeout(d time.Duration) Option {
	return func(c *Client) { c.timeout = d }
}

// WithRetries sets the connection-failure retry count (default 1).
func WithRetries(n int) Option {
	return func(c *Client) { c.retries = n }
}

// WithHeaders adds extra request headers (e.g. gateway auth "X-API-KEY").
// Same-name X-Timestamp/X-Nonce entries take precedence over the automatically
// generated anti-replay headers (advanced usage: a colliding nonce gets
// rejected by the server when anti-replay is on).
func WithHeaders(h map[string]string) Option {
	return func(c *Client) {
		for k, v := range h {
			c.headers[k] = v
		}
	}
}

// New creates a client for the engine at baseURL (e.g. http://radar-host:6580).
func New(baseURL string, opts ...Option) (*Client, error) {
	if baseURL == "" {
		return nil, fmt.Errorf("baseURL 不能为空")
	}
	c := &Client{
		baseURL: trimSlash(baseURL),
		timeout: 10 * time.Second,
		retries: 1,
		headers: map[string]string{"Content-Type": "application/json"},
		http:    &http.Client{},
	}
	for _, opt := range opts {
		opt(c)
	}
	c.http.Timeout = c.timeout
	return c, nil
}

func trimSlash(s string) string {
	for len(s) > 0 && s[len(s)-1] == '/' {
		s = s[:len(s)-1]
	}
	return s
}

// do performs the HTTP call, parses the JSON payload, and classifies errors.
// Connection-setup failures are retried (request never reached the server);
// read timeouts are NOT retried (the event may have been persisted).
func (c *Client) do(method, pathWithQuery string, jsonBody []byte) (map[string]any, error) {
	maxAttempts := c.retries + 1
	for attempt := 0; attempt < maxAttempts; attempt++ {
		var bodyReader io.Reader
		if jsonBody != nil {
			bodyReader = bytes.NewReader(jsonBody)
		}
		req, reqErr := http.NewRequest(method, c.baseURL+pathWithQuery, bodyReader)
		if reqErr != nil {
			return nil, &APIError{Message: fmt.Sprintf("构造请求失败: %v", reqErr)}
		}
		for k, v := range c.headers {
			req.Header.Set(k, v)
		}
		// Anti-replay headers are regenerated per attempt (nonce contract: unique
		// per request, including retries). Header.Get canonicalizes the key, so
		// user-supplied same-name headers in any casing are detected and win.
		if req.Header.Get("X-Timestamp") == "" {
			req.Header.Set("X-Timestamp", strconv.FormatInt(time.Now().Unix(), 10))
		}
		if req.Header.Get("X-Nonce") == "" {
			req.Header.Set("X-Nonce", newNonce())
		}
		resp, doErr := c.http.Do(req)
		if doErr != nil {
			if isTimeout(doErr) {
				return nil, &ConnectionError{Message: fmt.Sprintf(
					"请求超时（读超时不自动重试——事件可能已到达服务端，请用新 reqId 重试）: %v", doErr)}
			}
			if attempt == maxAttempts-1 {
				return nil, &ConnectionError{Message: fmt.Sprintf(
					"无法连接 %s（重试 %d 次后仍失败）: %v", c.baseURL, c.retries, doErr)}
			}
			continue
		}
		body, readErr := io.ReadAll(resp.Body)
		resp.Body.Close()
		if readErr != nil {
			return nil, &ResponseError{Message: fmt.Sprintf("读取响应失败: %v", readErr)}
		}
		if resp.StatusCode == 401 || resp.StatusCode == 403 {
			return nil, &AuthError{Message: fmt.Sprintf("鉴权失败 (HTTP %d)——检查网关/反代鉴权配置", resp.StatusCode)}
		}
		if resp.StatusCode >= 400 {
			return nil, &APIError{Message: fmt.Sprintf("引擎返回错误 (HTTP %d): %s", resp.StatusCode, snippet(body))}
		}
		var payload map[string]any
		if unmarshalErr := json.Unmarshal(body, &payload); unmarshalErr != nil {
			return nil, &ResponseError{Message: fmt.Sprintf(
				"响应不是合法 JSON (HTTP %d)——检查是否命中反向代理错误页: %s", resp.StatusCode, snippet(body))}
		}
		return payload, nil
	}
	return nil, &ConnectionError{Message: "unreachable"}
}

func isTimeout(err error) bool {
	te, ok := err.(interface{ Timeout() bool })
	return ok && te.Timeout()
}

func snippet(body []byte) string {
	const max = 200
	if len(body) > max {
		return string(body[:max])
	}
	return string(body)
}

// decide posts one event and returns the parsed decision payload.
// Returns (*DecisionResult, nil) on success, or a classified error on failure.
func (c *Client) decide(guid string, event map[string]any, reqID string) (*DecisionResult, error) {
	if reqID == "" {
		reqID = newReqID()
	}
	body, _ := json.Marshal(map[string]any{
		"guid":     guid,
		"reqId":    reqID,
		"jsonInfo": event,
	})
	payload, err := c.do("POST", "/services/v1/upload", body)
	if err != nil {
		return nil, err
	}
	result := newDecisionResult(payload)
	if !result.Success {
		return nil, &APIError{Message: fmt.Sprintf("决策失败: %s (code=%s)", result.Msg, result.Code),
			Code: result.Code, Msg: result.Msg, Payload: payload}
	}
	return result, nil
}

// getScore fetches a cached decision by reqId (expired → APIError with Code "601").
func (c *Client) getScore(guid, reqID string) (*DecisionResult, error) {
	payload, err := c.do("GET", "/services/v1/getScore?scenarioGuid="+
		url.QueryEscape(guid)+"&reqId="+url.QueryEscape(reqID), nil)
	if err != nil {
		return nil, err
	}
	result := newDecisionResult(payload)
	if !result.Success {
		return nil, &APIError{Message: fmt.Sprintf("结果查询失败: %s (code=%s)", result.Msg, result.Code),
			Code: result.Code, Msg: result.Msg, Payload: payload}
	}
	return result, nil
}

// syncLabel pushes the final disposition truth for one event (v7.4 label feedback).
// label is one of LabelFraudConfirmed / LabelFalsePositive / LabelInconclusive.
func (c *Client) syncLabel(guid, eventID, label, note, source string) (map[string]any, error) {
	body := map[string]any{"guid": guid, "eventId": eventID, "label": label}
	if note != "" {
		body["note"] = note
	}
	if source != "" {
		body["source"] = source
	}
	raw, _ := json.Marshal(body)
	payload, err := c.do("POST", "/services/v1/syncLabel", raw)
	if err != nil {
		return nil, err
	}
	success, _ := payload["success"].(bool)
	if !success {
		return nil, &APIError{Message: fmt.Sprintf("标签推送失败: %v", payload["msg"]),
			Msg: fmt.Sprint(payload["msg"]), Payload: payload}
	}
	data, _ := payload["data"].(map[string]any)
	if data == nil {
		data = map[string]any{}
	}
	return data, nil
}

// syncStatus writes back the event status (status != "1" events exit AGGREGATE scope).
// Returns whether any event was updated.
func (c *Client) syncStatus(guid, eventID, status string) (bool, error) {
	raw, _ := json.Marshal(map[string]any{"guid": guid, "eventId": eventID, "status": status})
	payload, err := c.do("POST", "/services/v1/syncStatus", raw)
	if err != nil {
		return false, err
	}
	success, _ := payload["success"].(bool)
	if !success {
		return false, &APIError{Message: fmt.Sprintf("状态回写失败: %v", payload["msg"])}
	}
	data, _ := payload["data"].(map[string]any)
	updated, _ := data["updated"].(bool)
	return updated, nil
}
