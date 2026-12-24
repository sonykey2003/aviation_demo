from __future__ import annotations

import asyncio
import os
import random
import secrets
import time
from typing import Any

from fastapi import FastAPI, HTTPException

from straits_common.health import health_payload
from straits_common.http import TraceHeadersMiddleware, install_error_handlers
from straits_common.logging_setup import configure_logging

from .responder import choose_tool, summarize_tool_results
from .tokens import estimate_tokens

SERVICE = "mock-llm"
VERSION = os.getenv("SERVICE_VERSION", "0.1.0")
ENVIRONMENT = os.getenv("DEPLOYMENT_ENVIRONMENT", "non-prod")
STARTED_AT = time.monotonic()

configure_logging(SERVICE)
app = FastAPI(title="mock-llm")
app.add_middleware(TraceHeadersMiddleware, service_name=SERVICE)
install_error_handlers(app, SERVICE)


@app.get("/healthz")
def healthz():
    return health_payload(SERVICE, VERSION, ENVIRONMENT, [], STARTED_AT)


@app.get("/v1/models")
def models():
    model_name = os.getenv("MOCK_LLM_MODEL_NAME", "straits-mock-1")
    return {"object": "list", "data": [{"id": model_name, "object": "model", "owned_by": "straits-air"}]}


@app.post("/v1/chat/completions")
async def chat_completions(payload: dict[str, Any]):
    if payload.get("stream") is True:
        raise HTTPException(status_code=400, detail="streaming is not supported")

    low = int(os.getenv("MOCK_LLM_LATENCY_MS_MIN", "300"))
    high = int(os.getenv("MOCK_LLM_LATENCY_MS_MAX", "900"))
    await asyncio.sleep(random.randint(low, high) / 1000)

    messages = payload.get("messages", [])
    tools = payload.get("tools", [])
    model = payload.get("model", os.getenv("MOCK_LLM_MODEL_NAME", "straits-mock-1"))
    last_user = next((m for m in reversed(messages) if m.get("role") == "user"), None)
    last_content = (last_user or {}).get("content", "")
    sys_msg = next((m for m in messages if m.get("role") == "system"), {}).get("content", "")

    if str(sys_msg).startswith("You are an evaluator"):
        content = '{"score": 0.86, "reason": "Relevant and grounded in tool results."}'
        finish_reason = "stop"
        message = {"role": "assistant", "content": content}
    elif any(m.get("role") == "tool" for m in messages):
        content = summarize_tool_results(messages)
        finish_reason = "stop"
        message = {"role": "assistant", "content": content}
    elif tools:
        tool = choose_tool(last_content)
        if tool:
            tool_name, tool_args = tool
            message = {
                "role": "assistant",
                "tool_calls": [
                    {
                        "id": f"call_{secrets.token_hex(4)}",
                        "type": "function",
                        "function": {"name": tool_name, "arguments": __import__("json").dumps(tool_args)},
                    }
                ],
            }
            finish_reason = "tool_calls"
        else:
            message = {
                "role": "assistant",
                "content": "I can check flight status, search flights, explain baggage policy, and review StraitsMiles balances.",
            }
            finish_reason = "stop"
    else:
        message = {
            "role": "assistant",
            "content": "I can check flight status, search flights, explain baggage policy, and review StraitsMiles balances.",
        }
        finish_reason = "stop"

    prompt_chars = sum(len(str(m.get("content", ""))) for m in messages) + len(str(tools))
    completion_chars = len(str(message.get("content", ""))) + len(str(message.get("tool_calls", "")))
    prompt_tokens = estimate_tokens("x" * prompt_chars)
    completion_tokens = estimate_tokens("x" * completion_chars)
    now = int(time.time())
    return {
        "id": f"chatcmpl-mock-{secrets.token_hex(6)}",
        "object": "chat.completion",
        "created": now,
        "model": model,
        "choices": [{"index": 0, "message": message, "finish_reason": finish_reason}],
        "usage": {
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": prompt_tokens + completion_tokens,
        },
    }
