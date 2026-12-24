from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from straits_common.chaos import Fault

from worker.main import _emit_pause_state_span


def test_emit_pause_state_span_uses_chaos_state_attribute():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    tracer = provider.get_tracer("test-notify-worker")
    fault = Fault("kafka-consumer-lag", "consumerLag", {"mode": "paused"}, None)

    _emit_pause_state_span(tracer, fault, "started")
    _emit_pause_state_span(tracer, fault, "stopped")

    spans = exporter.get_finished_spans()
    assert len(spans) == 2
    states = [span.attributes.get("chaos.state") for span in spans]
    assert states == ["started", "stopped"]
    assert "chaos.param.state" not in spans[0].attributes
