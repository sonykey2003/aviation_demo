from boarding_pass.tracing import extract_context


def test_extract_traceparent_attribute_first():
    record = {"messageAttributes": {"traceparent": {"stringValue": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"}}}
    ctx = extract_context(record, {"traceparent": "00-11111111111111111111111111111111-2222222222222222-01"})
    assert ctx is not None


def test_extract_traceparent_fallback_body():
    record = {"messageAttributes": {}}
    ctx = extract_context(record, {"traceparent": "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01"})
    assert ctx is not None
