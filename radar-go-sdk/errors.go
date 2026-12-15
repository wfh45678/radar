package radarsdk

// RadarError is the base error for all SDK errors (classification by handleability).
type RadarError struct {
	Message string
}

func (e *RadarError) Error() string { return e.Message }

// ConnectionError is a network-layer failure: connection setup / DNS / read timeout.
type ConnectionError struct {
	Message string
}

func (e *ConnectionError) Error() string { return e.Message }

// AuthError is an authentication failure (HTTP 401/403); gateway/proxy scenarios.
type AuthError struct {
	Message string
}

func (e *AuthError) Error() string { return e.Message }

// ResponseError means the response could not be parsed (proxy error page / gateway).
type ResponseError struct {
	Message string
}

func (e *ResponseError) Error() string { return e.Message }

// APIError is an engine business failure: HTTP non-2xx or success=false in the payload.
type APIError struct {
	Message string
	Code    string
	Msg     string
	Payload map[string]any
}

func (e *APIError) Error() string { return e.Message }
