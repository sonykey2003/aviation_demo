from fastapi.testclient import TestClient

from app.main import app


def test_openai_response_schema_and_usage_growth():
    client = TestClient(app)
    short = client.post(
        "/v1/chat/completions",
        json={"model": "straits-mock", "messages": [{"role": "user", "content": "Hi"}], "tools": []},
    ).json()
    long = client.post(
        "/v1/chat/completions",
        json={"model": "straits-mock", "messages": [{"role": "user", "content": "Hi " * 200}], "tools": []},
    ).json()
    assert short["object"] == "chat.completion"
    assert "choices" in short and "usage" in short
    assert long["usage"]["prompt_tokens"] >= short["usage"]["prompt_tokens"]


def test_tool_calls_and_summarization():
    client = TestClient(app)
    first = client.post(
        "/v1/chat/completions",
        json={
            "model": "straits-mock",
            "messages": [{"role": "user", "content": "Is SX318 on time today?"}],
            "tools": [{"type": "function", "function": {"name": "get_flight_status"}}],
        },
    ).json()
    assert first["choices"][0]["finish_reason"] == "tool_calls"

    second = client.post(
        "/v1/chat/completions",
        json={
            "model": "straits-mock",
            "messages": [
                {"role": "user", "content": "Is SX318 on time today?"},
                {"role": "assistant", "tool_calls": first["choices"][0]["message"]["tool_calls"]},
                {
                    "role": "tool",
                    "name": "get_flight_status",
                    "tool_call_id": first["choices"][0]["message"]["tool_calls"][0]["id"],
                    "content": '{"results":[{"flightNo":"SX318","status":"ON_TIME","gate":"B6"}]}',
                },
            ],
            "tools": [{"type": "function", "function": {"name": "get_flight_status"}}],
        },
    ).json()
    assert second["choices"][0]["finish_reason"] == "stop"
    assert "SX318" in second["choices"][0]["message"]["content"]
