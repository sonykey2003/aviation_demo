from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any

import httpx
from opentelemetry import metrics, trace
from opentelemetry.trace import SpanKind, Status, StatusCode

from straits_common.chaos import mark_span, should_inject
from straits_common.ids import trace_id_hex

from .evaluation import run_evaluation_background
from .pricing import compute_cost
from .prompts import SYSTEM_PROMPT
from .tools import TOOL_SCHEMAS, execute_tool, parse_tool_args


class LlmTimeoutError(TimeoutError):
    def __init__(self, *, injected: bool):
        super().__init__("timeout")
        self.injected = injected


async def run_agent(
    *,
    llm_client,
    model: str,
    provider: str,
    timeout_ms: int,
    max_tokens: int,
    price_in: float,
    price_out: float,
    session_id: str,
    user_message: str,
    member_id: str | None,
    authorization: str | None,
    booking_url: str,
    loyalty_url: str,
    kb_docs: list,
    chaos,
    eval_sample_rate: float,
    background_tasks=None,
) -> dict[str, Any]:
    tracer = trace.get_tracer("assistant-svc")
    meter = metrics.get_meter("assistant-svc")
    token_hist = meter.create_histogram("gen_ai.client.token.usage", unit="{token}")
    duration_hist = meter.create_histogram("gen_ai.client.operation.duration", unit="s")
    cost_counter = meter.create_counter("assistant.llm.cost_usd")
    tool_calls: list[dict[str, Any]] = []
    citations: list[dict[str, str]] = []
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user_message}]
    llm_calls = 0
    retries = 0
    degraded = False
    total_in = 0
    total_out = 0
    injected_scenarios: set[str] = set()
    capture_message_content = os.getenv("OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT", "false").strip().lower() == "true"

    retry_fault = chaos.fault("llmRetryLoop")
    timeout_fault = chaos.fault("llmTimeout")
    token_spike_fault = chaos.fault("llmTokenSpike")

    if token_spike_fault:
        multiplier = int(token_spike_fault.params.get("multiplier", 20))
        kb_blob = "\n\n".join([doc.content for doc in kb_docs])[:3000]
        messages[0]["content"] = SYSTEM_PROMPT + "\n\n" + (kb_blob + "\n") * multiplier
        max_tokens = max_tokens * min(multiplier, 8)
        injected_scenarios.add(token_spike_fault.scenario)

    async def _chat(messages_payload, tools_payload, call_timeout, call_max_tokens, force_invalid_response=False):
        nonlocal llm_calls, total_in, total_out
        with tracer.start_as_current_span(f"chat {model}", kind=SpanKind.CLIENT) as span:
            timeout_injected = False
            span.set_attribute("gen_ai.operation.name", "chat")
            span.set_attribute("gen_ai.provider.name", provider)
            span.set_attribute("gen_ai.request.model", model)
            span.set_attribute("gen_ai.request.max_tokens", call_max_tokens)
            span.set_attribute("gen_ai.request.temperature", 0.2)
            span.set_attribute("server.address", llm_client._client.base_url.host or "")  # noqa: SLF001
            span.set_attribute("server.port", llm_client._client.base_url.port or 80)  # noqa: SLF001
            if timeout_fault and should_inject(float(timeout_fault.params.get("probability", 1.0))):
                mark_span(span, timeout_fault, timeout_ms=int(timeout_fault.params.get("timeoutMs", 250)))
                call_timeout = int(timeout_fault.params.get("timeoutMs", 250))
                injected_scenarios.add(timeout_fault.scenario)
                timeout_injected = True
            if retry_fault:
                mark_span(span, retry_fault, max_retries=int(retry_fault.params.get("maxRetries", 5)))
                injected_scenarios.add(retry_fault.scenario)
            if token_spike_fault:
                mark_span(span, token_spike_fault, multiplier=int(token_spike_fault.params.get("multiplier", 20)))
            try:
                response = await llm_client.chat(
                    model=model,
                    messages=messages_payload,
                    tools=tools_payload,
                    timeout_ms=call_timeout,
                    max_tokens=call_max_tokens,
                )
            except (asyncio.TimeoutError, httpx.TimeoutException) as exc:
                span.set_attribute("error.type", "timeout")
                span.set_status(Status(StatusCode.ERROR, "timeout"))
                raise LlmTimeoutError(injected=timeout_injected) from exc
            except httpx.HTTPStatusError as exc:
                status_code = exc.response.status_code
                span.set_attribute("error.type", f"http_{status_code}")
                span.set_status(Status(StatusCode.ERROR, f"http_{status_code}"))
                raise
            except Exception as exc:
                code = getattr(getattr(exc, "response", None), "status_code", None)
                span.set_attribute("error.type", f"http_{code}" if code else "http_error")
                span.set_status(Status(StatusCode.ERROR, str(exc)))
                raise
            usage = response.get("usage", {})
            in_tokens = int(usage.get("prompt_tokens", 0))
            out_tokens = int(usage.get("completion_tokens", 0))
            total_in += in_tokens
            total_out += out_tokens
            cost = compute_cost(in_tokens, out_tokens, price_in, price_out)
            llm_calls += 1
            choice = response.get("choices", [{}])[0]
            finish_reason = choice.get("finish_reason")
            span.set_attribute("gen_ai.response.model", str(response.get("model", model)))
            span.set_attribute("gen_ai.response.id", str(response.get("id", "")))
            span.set_attribute("gen_ai.response.finish_reasons", [finish_reason] if isinstance(finish_reason, str) else [])
            span.set_attribute("gen_ai.usage.input_tokens", in_tokens)
            span.set_attribute("gen_ai.usage.output_tokens", out_tokens)
            span.set_attribute("gen_ai.usage.cost_usd", cost)
            if capture_message_content:
                span.set_attribute("gen_ai.input.messages", json.dumps(messages_payload, ensure_ascii=True))
                message = choice.get("message", {})
                span.set_attribute("gen_ai.output.messages", json.dumps([message], ensure_ascii=True))
            if force_invalid_response:
                span.add_event("invalid_response", {"error.type": "invalid_response"})
                span.set_attribute("error.type", "invalid_response")
                span.set_status(Status(StatusCode.ERROR, "invalid_response"))
            token_hist.record(in_tokens, {"gen_ai.token.type": "input", "gen_ai.request.model": model, "gen_ai.provider.name": provider, "gen_ai.operation.name": "chat"})
            token_hist.record(out_tokens, {"gen_ai.token.type": "output", "gen_ai.request.model": model, "gen_ai.provider.name": provider, "gen_ai.operation.name": "chat"})
            cost_counter.add(cost)
            return response

    final_reply = "I can help with flights, check-in, and StraitsMiles."
    with tracer.start_as_current_span("invoke_agent straits-assistant") as agent_span:
        agent_span.set_attribute("gen_ai.operation.name", "invoke_agent")
        agent_span.set_attribute("gen_ai.provider.name", provider)
        agent_span.set_attribute("gen_ai.agent.name", "straits-assistant")
        agent_span.set_attribute("gen_ai.conversation.id", session_id)
        agent_span.set_attribute("gen_ai.request.model", model)
        agent_span.set_attribute("gen_ai.input.messages", json.dumps([{"role": "user", "content": user_message}], ensure_ascii=True))
        if member_id:
            agent_span.set_attribute("member.id", member_id)

        max_rounds = 3
        if retry_fault:
            max_rounds = max(1, int(retry_fault.params.get("maxRetries", 5)) + 1)
        for _ in range(max_rounds):
            start = asyncio.get_running_loop().time()
            response = await _chat(messages, TOOL_SCHEMAS, timeout_ms, max_tokens, force_invalid_response=retry_fault is not None)
            duration_hist.record(
                asyncio.get_running_loop().time() - start,
                {"gen_ai.request.model": model, "gen_ai.provider.name": provider, "gen_ai.operation.name": "chat"},
            )
            choice = response.get("choices", [{}])[0]
            finish = choice.get("finish_reason")
            message = choice.get("message", {})
            if retry_fault:
                max_retries = int(retry_fault.params.get("maxRetries", 5))
                if retries < max_retries:
                    retries += 1
                    await asyncio.sleep(int(retry_fault.params.get("backoffMs", 200)) / 1000)
                    continue
                degraded = True
                retries = max_retries
                final_reply = "I’m having trouble validating the response right now. Please try again."
                break

            if finish == "tool_calls" and message.get("tool_calls"):
                messages.append({"role": "assistant", "tool_calls": message["tool_calls"], "content": message.get("content")})
                for call in message["tool_calls"]:
                    args = parse_tool_args(call["function"].get("arguments", "{}"))
                    with tracer.start_as_current_span(f"execute_tool {call['function']['name']}") as tool_span:
                        tool_span.set_attribute("gen_ai.operation.name", "execute_tool")
                        tool_span.set_attribute("gen_ai.tool.name", call["function"]["name"])
                        tool_span.set_attribute("gen_ai.tool.call.id", call["id"])
                        tool_span.set_attribute("gen_ai.tool.type", "function")
                        tool_span.set_attribute("gen_ai.tool.call.arguments", json.dumps(args, ensure_ascii=True))
                        started_at = time.perf_counter()
                        status = "ok"
                        try:
                            result = await execute_tool(
                                name=call["function"]["name"],
                                args=args,
                                booking_url=booking_url,
                                loyalty_url=loyalty_url,
                                kb_docs=kb_docs,
                                authorization=authorization,
                            )
                        except Exception as exc:
                            result = {"error": str(exc)}
                            status = "error"
                            tool_span.set_status(Status(StatusCode.ERROR, str(exc)))
                            tool_span.set_attribute("error.type", type(exc).__name__)
                        duration_ms = int((time.perf_counter() - started_at) * 1000)
                        tool_span.set_attribute("gen_ai.tool.call.result", json.dumps(result, ensure_ascii=True)[:2048])
                    tool_calls.append(
                        {
                            "id": call["id"],
                            "name": call["function"]["name"],
                            "arguments": args,
                            "status": status,
                            "durationMs": duration_ms,
                        }
                    )
                    if call["function"]["name"] == "search_knowledge_base":
                        for item in result.get("results", []):
                            citations.append({"docId": item["id"], "title": item["title"]})
                    messages.append({"role": "tool", "tool_call_id": call["id"], "name": call["function"]["name"], "content": json.dumps(result, ensure_ascii=True)})
                continue

            final_reply = message.get("content", final_reply)
            break

        evaluation_kwargs = {
            "sample_rate": eval_sample_rate,
            "model": model,
            "provider": provider,
            "message": user_message,
            "reply": final_reply,
            "llm_client": llm_client,
        }
        if background_tasks is not None:
            background_tasks.add_task(run_evaluation_background, **evaluation_kwargs)
        else:
            await run_evaluation_background(**evaluation_kwargs)

        total_cost = compute_cost(total_in, total_out, price_in, price_out)
        agent_span.set_attribute("gen_ai.usage.input_tokens", total_in)
        agent_span.set_attribute("gen_ai.usage.output_tokens", total_out)
        agent_span.set_attribute("gen_ai.usage.cost_usd", total_cost)
        agent_span.set_attribute("gen_ai.output.messages", json.dumps([{"role": "assistant", "content": final_reply}], ensure_ascii=True))
        agent_span.set_attribute("assistant.llm_calls", llm_calls)
        agent_span.set_attribute("assistant.retries", retries)

    return {
        "reply": final_reply,
        "toolCalls": tool_calls,
        "citations": citations,
        "model": model,
        "usage": {
            "inputTokens": total_in,
            "outputTokens": total_out,
            "totalTokens": total_in + total_out,
            "costUsd": compute_cost(total_in, total_out, price_in, price_out),
        },
        "llmCalls": llm_calls,
        "retries": retries,
        "degraded": degraded,
        "injectedScenarios": sorted(injected_scenarios),
        "traceId": trace_id_hex(),
    }
