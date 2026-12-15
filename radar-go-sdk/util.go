package radarsdk

import (
	"fmt"
	"time"
)

func fmtSprintf(format string, v any) string { return fmt.Sprintf(format, v) }

func timeNowUnixNano() int64 { return time.Now().UnixNano() }

func monotonic() float64 { return float64(time.Now().UnixNano()) / 1e9 }
