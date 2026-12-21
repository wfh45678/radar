package radarsdk

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"strconv"
	"time"
)

func fmtSprintf(format string, v any) string { return fmt.Sprintf(format, v) }

func timeNowUnixNano() int64 { return time.Now().UnixNano() }

func monotonic() float64 { return float64(time.Now().UnixNano()) / 1e9 }

// newNonce returns a fresh 128-bit random hex string for the X-Nonce
// anti-replay header (crypto/rand only; no third-party dependency).
func newNonce() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		// Fallback if the entropy source is unavailable (practically unreachable
		// on supported platforms): a nanosecond timestamp is still per-call unique.
		return strconv.FormatInt(timeNowUnixNano(), 36)
	}
	return hex.EncodeToString(b[:])
}
