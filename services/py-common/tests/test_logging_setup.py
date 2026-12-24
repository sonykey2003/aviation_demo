import json
import logging

from straits_common.logging_setup import configure_logging


def test_logging_json_keys(capsys):
    configure_logging("unit-service")
    logger = logging.getLogger("test")
    logger.info("hello")
    out = capsys.readouterr().out.strip().splitlines()[-1]
    payload = json.loads(out)
    assert payload["service"] == "unit-service"
    assert payload["message"] == "hello"
    assert "trace_id" in payload
    assert "span_id" in payload
