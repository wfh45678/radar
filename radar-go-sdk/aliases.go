package radarsdk

// Exported method aliases (Go naming convention: exported methods capitalized;
// lowercase forms are the internal implementations shared with the batch channel).

// Decide submits one event for a real-time decision.
func (c *Client) Decide(guid string, event map[string]any, reqID string) (*DecisionResult, error) {
	return c.decide(guid, event, reqID)
}

// GetScore fetches a cached decision by reqId.
func (c *Client) GetScore(guid, reqID string) (*DecisionResult, error) {
	return c.getScore(guid, reqID)
}

// SyncLabel pushes the final disposition truth for one event.
func (c *Client) SyncLabel(guid, eventID, label, note, source string) (map[string]any, error) {
	return c.syncLabel(guid, eventID, label, note, source)
}

// SyncStatus writes back the event status.
func (c *Client) SyncStatus(guid, eventID, status string) (bool, error) {
	return c.syncStatus(guid, eventID, status)
}
