from __future__ import annotations

from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, Header, Request
from pydantic import BaseModel, Field

from straits_common.http import ApiError

from .agent import LlmTimeoutError, run_agent

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


class ChatRequest(BaseModel):
    sessionId: str
    message: str = Field(min_length=1, max_length=2000)
    memberId: str | None = None
    channel: str = "web"
    locale: str = "en-SG"


def _deps(request: Request) -> dict[str, Any]:
    return request.app.state.deps


@router.post("/chat")
async def chat(
    payload: ChatRequest,
    request: Request,
    background_tasks: BackgroundTasks,
    authorization: str | None = Header(default=None),
    deps: dict[str, Any] = Depends(_deps),
):
    try:
        result = await run_agent(
            llm_client=deps["llm_client"],
            model=deps["llm_model"],
            provider=deps["llm_provider"],
            timeout_ms=deps["timeout_ms"],
            max_tokens=deps["max_tokens"],
            price_in=deps["price_in"],
            price_out=deps["price_out"],
            session_id=payload.sessionId,
            user_message=payload.message,
            member_id=payload.memberId,
            authorization=authorization,
            booking_url=deps["booking_url"],
            loyalty_url=deps["loyalty_url"],
            kb_docs=deps["kb_docs"],
            chaos=deps["chaos"],
            eval_sample_rate=deps["eval_sample_rate"],
            background_tasks=background_tasks,
        )
    except LlmTimeoutError as exc:
        chaos = "llm-timeout" if exc.injected else None
        if chaos:
            request.state.chaos_scenario = chaos
        raise ApiError(504, "LLM_TIMEOUT", "Assistant request timed out", chaos=chaos)
    except TimeoutError:
        raise ApiError(504, "LLM_TIMEOUT", "Assistant request timed out")
    except Exception as exc:
        raise ApiError(502, "UPSTREAM_ERROR", "Assistant upstream failed", {"error": str(exc)}) from exc

    injected = result.pop("injectedScenarios", [])
    if injected:
        request.state.chaos_scenario = ",".join(injected)
    return {"sessionId": payload.sessionId, **result}
