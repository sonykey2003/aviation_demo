from worker.validation import parse_checkin_event


def test_validation_valid_event():
    raw = b'{"eventId":"1","eventType":"checkin.completed","eventVersion":1,"occurredAt":"2026-01-01T00:00:00.000Z","pnr":"K7Q2XZ","passengerId":"P1","passengerName":"TAN/MEI LING MS","segment":{"flightNo":"SX318"},"seat":"32A","channel":"web","sessionId":"cs_1"}'
    payload, error = parse_checkin_event(raw)
    assert error is None
    assert payload["pnr"] == "K7Q2XZ"


def test_validation_invalid_json():
    payload, error = parse_checkin_event(b'{"not":"json"')
    assert payload is None
    assert error == "invalid json"


def test_validation_missing_field():
    raw = b'{"eventId":"1","eventType":"checkin.completed","eventVersion":1,"occurredAt":"2026-01-01T00:00:00.000Z","passengerId":"P1","passengerName":"X","segment":{},"seat":"32A","channel":"web","sessionId":"cs_1"}'
    payload, error = parse_checkin_event(raw)
    assert payload is None
    assert "missing required field" in error
