import asyncio

import pytest
import httpx
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

from app.agent import run_agent
from app.retrieval import KbDoc, search_kb


class FakeChaos:
    def __init__(self, faults=None):
        self._faults = faults or {}

    def fault(self, key):
        return self._faults.get(key)

    def active_scenarios(self):
        return []


class Fault:
    def __init__(self, scenario, flag_key, params):
        self.scenario = scenario
        self.flag_key = flag_key
        self.params = params


class FakeLlm:
    def __init__(self, responses=None, timeout=False, error=None):
        self.responses = responses or []
        self.calls = []
        self.timeout = timeout
        self.error = error
        self._client = type("base", (), {"base_url": type("u", (), {"host": "litellm", "port": 4000})()})()

    async def chat(self, **kwargs):
        self.calls.append(kwargs)
        if self.timeout:
            raise asyncio.TimeoutError()
        if self.error is not None:
            raise self.error
        if not self.responses:
            return {
                "choices": [{"finish_reason": "stop", "message": {"content": "ok"}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
            }
        return self.responses.pop(0)


@pytest.mark.asyncio
async def test_tool_call_round_trip():
    llm = FakeLlm(
        responses=[
            {
                "choices": [
                    {
                        "finish_reason": "tool_calls",
                        "message": {
                            "tool_calls": [
                                {
                                    "id": "call_1",
                                    "function": {"name": "search_knowledge_base", "arguments": '{"query":"baggage allowance"}'},
                                }
                            ]
                        },
                    }
                ],
                "usage": {"prompt_tokens": 100, "completion_tokens": 10, "total_tokens": 110},
            },
            {
                "choices": [{"finish_reason": "stop", "message": {"content": "Economy Lite includes 20kg checked baggage."}}],
                "usage": {"prompt_tokens": 80, "completion_tokens": 20, "total_tokens": 100},
            },
        ]
    )
    docs = [KbDoc(id="kb-baggage", title="Baggage allowance", content="Economy Lite includes 20kg checked baggage.")]
    result = await run_agent(
        llm_client=llm,
        model="straits-mock",
        provider="openai",
        timeout_ms=15000,
        max_tokens=512,
        price_in=0.00025,
        price_out=0.00125,
        session_id="as_1",
        user_message="What is baggage allowance?",
        member_id=None,
        authorization=None,
        booking_url="http://booking-svc:8081",
        loyalty_url="http://loyalty-svc:8082",
        kb_docs=docs,
        chaos=FakeChaos(),
        eval_sample_rate=0.0,
    )
    assert result["llmCalls"] == 2
    assert result["toolCalls"][0]["name"] == "search_knowledge_base"
    assert result["citations"][0]["docId"] == "kb-baggage"
    assert result["usage"]["inputTokens"] == 180


@pytest.mark.asyncio
async def test_timeout_fault_raises():
    llm = FakeLlm(error=httpx.ReadTimeout("timed out"))
    chaos = FakeChaos({"llmTimeout": Fault("llm-timeout", "llmTimeout", {"probability": 1.0, "timeoutMs": 100})})
    try:
        await run_agent(
            llm_client=llm,
            model="straits-mock",
            provider="openai",
            timeout_ms=15000,
            max_tokens=512,
            price_in=0.00025,
            price_out=0.00125,
            session_id="as_1",
            user_message="hello",
            member_id=None,
            authorization=None,
            booking_url="http://booking-svc:8081",
            loyalty_url="http://loyalty-svc:8082",
            kb_docs=[],
            chaos=chaos,
            eval_sample_rate=0.0,
        )
    except TimeoutError:
        assert True
    else:
        raise AssertionError("Expected timeout")


@pytest.mark.asyncio
async def test_retry_loop_degraded():
    llm = FakeLlm()
    chaos = FakeChaos({"llmRetryLoop": Fault("llm-retry-loop", "llmRetryLoop", {"maxRetries": 2, "backoffMs": 0})})
    result = await run_agent(
        llm_client=llm,
        model="straits-mock",
        provider="openai",
        timeout_ms=15000,
        max_tokens=512,
        price_in=0.00025,
        price_out=0.00125,
        session_id="as_1",
        user_message="hello",
        member_id=None,
        authorization=None,
        booking_url="http://booking-svc:8081",
        loyalty_url="http://loyalty-svc:8082",
        kb_docs=[],
        chaos=chaos,
        eval_sample_rate=0.0,
    )
    assert result["degraded"] is True
    assert result["retries"] == 2


@pytest.mark.asyncio
async def test_token_spike_changes_prompt_and_max_tokens():
    llm = FakeLlm()
    docs = [KbDoc(id="a", title="A", content="policy text")]
    chaos = FakeChaos({"llmTokenSpike": Fault("llm-token-spike", "llmTokenSpike", {"multiplier": 5})})
    await run_agent(
        llm_client=llm,
        model="straits-mock",
        provider="openai",
        timeout_ms=15000,
        max_tokens=512,
        price_in=0.00025,
        price_out=0.00125,
        session_id="as_1",
        user_message="hello",
        member_id=None,
        authorization=None,
        booking_url="http://booking-svc:8081",
        loyalty_url="http://loyalty-svc:8082",
        kb_docs=docs,
        chaos=chaos,
        eval_sample_rate=0.0,
    )
    first_call = llm.calls[0]
    assert len(first_call["messages"][0]["content"]) > 50
    assert first_call["max_tokens"] == 2560


def test_kb_retrieval_prefers_baggage():
    docs = [
        KbDoc(id="kb-baggage", title="Baggage", content="baggage allowance baggage allowance"),
        KbDoc(id="kb-lounge", title="Lounges", content="lounge entry"),
    ]
    result = search_kb(docs, "baggage allowance", limit=1)
    assert result[0]["id"] == "kb-baggage"


@pytest.mark.asyncio
async def test_genai_span_attributes_present():
    exporter = InMemorySpanExporter()
    provider = TracerProvider()
    provider.add_span_processor(SimpleSpanProcessor(exporter))
    trace.set_tracer_provider(provider)

    llm = FakeLlm()
    await run_agent(
        llm_client=llm,
        model="straits-mock",
        provider="openai",
        timeout_ms=15000,
        max_tokens=512,
        price_in=0.00025,
        price_out=0.00125,
        session_id="as_1",
        user_message="hello",
        member_id=None,
        authorization=None,
        booking_url="http://booking-svc:8081",
        loyalty_url="http://loyalty-svc:8082",
        kb_docs=[],
        chaos=FakeChaos(),
        eval_sample_rate=0.0,
    )
    spans = exporter.get_finished_spans()
    invoke = [s for s in spans if s.name == "invoke_agent straits-assistant"][0]
    assert "gen_ai.operation.name" in invoke.attributes
    assert "gen_ai.usage.input_tokens" in invoke.attributes


@pytest.mark.asyncio
async def test_tool_error_does_not_fail_request(monkeypatch):
    llm = FakeLlm(
        responses=[
            {
                "choices": [
                    {
                        "finish_reason": "tool_calls",
                        "message": {
                            "tool_calls": [
                                {
                                    "id": "call_1",
                                    "function": {"name": "get_flight_status", "arguments": '{"flightNo":"SX318"}'},
                                }
                            ]
                        },
                    }
                ],
                "usage": {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20},
            },
            {
                "choices": [{"finish_reason": "stop", "message": {"content": "fallback answer"}}],
                "usage": {"prompt_tokens": 10, "completion_tokens": 10, "total_tokens": 20},
            },
        ]
    )

    async def _raise(*, name, args, booking_url, loyalty_url, kb_docs, authorization):
        raise RuntimeError("downstream error")

    monkeypatch.setattr("app.agent.execute_tool", _raise)
    result = await run_agent(
        llm_client=llm,
        model="straits-mock",
        provider="openai",
        timeout_ms=15000,
        max_tokens=512,
        price_in=0.00025,
        price_out=0.00125,
        session_id="as_1",
        user_message="status",
        member_id=None,
        authorization=None,
        booking_url="http://booking-svc:8081",
        loyalty_url="http://loyalty-svc:8082",
        kb_docs=[],
        chaos=FakeChaos(),
        eval_sample_rate=0.0,
    )
    assert result["reply"] == "fallback answer"
    assert result["toolCalls"][0]["status"] == "error"
