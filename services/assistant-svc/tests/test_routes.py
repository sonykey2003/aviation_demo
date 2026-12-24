from fastapi import FastAPI
from fastapi.testclient import TestClient

from straits_common.http import TraceHeadersMiddleware, install_error_handlers

from app.agent import LlmTimeoutError
from app.routes import router


def _app():
    app = FastAPI()
    app.add_middleware(TraceHeadersMiddleware, service_name="assistant-svc")
    install_error_handlers(app, "assistant-svc")
    app.include_router(router)
    app.state.deps = {
        "llm_client": None,
        "llm_model": "straits-mock",
        "llm_provider": "openai",
        "timeout_ms": 15000,
        "max_tokens": 512,
        "price_in": 0.00025,
        "price_out": 0.00125,
        "booking_url": "http://booking-svc:8081",
        "loyalty_url": "http://loyalty-svc:8082",
        "kb_docs": [],
        "chaos": type("C", (), {"fault": lambda *_: None})(),
        "eval_sample_rate": 0.0,
    }
    return app


def test_chat_validation():
    client = TestClient(_app())
    response = client.post("/api/assistant/chat", json={"sessionId": "as_1", "message": ""})
    assert response.status_code == 400


def test_chat_timeout_maps_to_llm_timeout(monkeypatch):
    async def _timeout(**kwargs):
        raise TimeoutError("timeout")

    monkeypatch.setattr("app.routes.run_agent", _timeout)
    client = TestClient(_app())
    response = client.post("/api/assistant/chat", json={"sessionId": "as_1", "message": "hello"})
    assert response.status_code == 504
    body = response.json()
    assert body["error"]["code"] == "LLM_TIMEOUT"
    assert body["error"]["chaos"] is None
    assert "X-Chaos-Scenario" not in response.headers


def test_chat_timeout_from_chaos_sets_header(monkeypatch):
    async def _timeout(**kwargs):
        raise LlmTimeoutError(injected=True)

    monkeypatch.setattr("app.routes.run_agent", _timeout)
    client = TestClient(_app())
    response = client.post("/api/assistant/chat", json={"sessionId": "as_1", "message": "hello"})
    assert response.status_code == 504
    body = response.json()
    assert body["error"]["code"] == "LLM_TIMEOUT"
    assert body["error"]["chaos"] == "llm-timeout"
    assert response.headers["X-Chaos-Scenario"] == "llm-timeout"


def test_chat_sets_chaos_header_when_injected(monkeypatch):
    async def _ok(**kwargs):
        return {
            "reply": "ok",
            "toolCalls": [],
            "citations": [],
            "model": "straits-mock",
            "usage": {"inputTokens": 1, "outputTokens": 1, "totalTokens": 2, "costUsd": 0.0},
            "llmCalls": 1,
            "retries": 0,
            "degraded": False,
            "injectedScenarios": ["llm-token-spike"],
            "traceId": "0" * 32,
        }

    monkeypatch.setattr("app.routes.run_agent", _ok)
    client = TestClient(_app())
    response = client.post("/api/assistant/chat", json={"sessionId": "as_1", "message": "hello"})
    assert response.status_code == 200
    assert response.headers["X-Chaos-Scenario"] == "llm-token-spike"
