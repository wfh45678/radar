package radarsdk

// DecisionResult objectifies one real-time decision (engine POST /services/v1/upload
// response; root-level fields are sibling to success/msg/code).
type DecisionResult struct {
	raw map[string]any

	Success    bool
	Msg        string
	Code       string
}

func newDecisionResult(payload map[string]any) *DecisionResult {
	success, _ := payload["success"].(bool)
	msg, _ := payload["msg"].(string)
	code, _ := payload["code"].(string)
	return &DecisionResult{raw: payload, Success: success, Msg: msg, Code: code}
}

// Raw returns the full original response (engine-side new fields need no SDK upgrade).
func (d *DecisionResult) Raw() map[string]any { return d.raw }

// Features returns the feature computation result, or nil.
func (d *DecisionResult) Features() map[string]any {
	m, _ := d.raw["features"].(map[string]any)
	return m
}

// Strategies returns the strategy execution result, or nil.
func (d *DecisionResult) Strategies() map[string]any {
	m, _ := d.raw["strategies"].(map[string]any)
	return m
}

// RespTimes returns per-stage latencies in ms, or nil.
func (d *DecisionResult) RespTimes() map[string]any {
	m, _ := d.raw["respTimes"].(map[string]any)
	return m
}

// HitsDetail returns hit-rule details grouped by strategy, or nil.
func (d *DecisionResult) HitsDetail() map[string][]HitRule {
	raw, _ := d.raw["hitsDetail"].(map[string]any)
	if raw == nil {
		return nil
	}
	grouped := make(map[string][]HitRule)
	for strategyKey, rules := range raw {
		list, _ := rules.([]any)
		for _, r := range list {
			m, _ := r.(map[string]any)
			if m == nil {
				continue
			}
			grouped[strategyKey] = append(grouped[strategyKey], hitRuleFrom(m))
		}
	}
	return grouped
}

// HitRules flattens all hit rules across strategies (engine return order).
func (d *DecisionResult) HitRules() []HitRule {
	var flat []HitRule
	for _, rules := range d.HitsDetail() {
		flat = append(flat, rules...)
	}
	return flat
}

// HitRule is one matched-rule detail.
type HitRule struct {
	Key   string
	Value float64
	Desc  string
}

func hitRuleFrom(m map[string]any) HitRule {
	value, _ := m["value"].(float64)
	desc, _ := m["desc"].(string)
	key, _ := m["key"].(string)
	return HitRule{Key: key, Value: value, Desc: desc}
}

func newReqID() string { return fmtSprintf("e2e-%d", timeNowUnixNano()) }
