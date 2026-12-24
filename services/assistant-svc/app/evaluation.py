from __future__ import annotations

import json
import logging
import random

from opentelemetry import trace
from opentelemetry.trace import SpanKind

logger = logging.getLogger("assistant-svc.evaluation")


async def maybe_evaluate(
    *,
    sample_rate: float,
    model: str,
    provider: str,
    message: str,
    reply: str,
    llm_client,
):
    if random.random() > sample_rate:
        return
    tracer = trace.get_tracer("assistant-svc")
    with tracer.start_as_current_span(f"chat {model}", kind=SpanKind.CLIENT) as chat_span:
        chat_span.set_attribute("gen_ai.operation.name", "chat")
        chat_span.set_attribute("gen_ai.provider.name", provider)
        chat_span.set_attribute("gen_ai.request.model", model)
        prompt = (
            "You are an evaluator. Return compact JSON: "
            '{"score": <0..1>, "reason": "<short explanation>"}.\n'
            f"User: {message}\nAssistant: {reply}"
        )
        response = await llm_client.chat(
            model=model,
            messages=[{"role": "system", "content": prompt}],
            tools=[],
            timeout_ms=10000,
            max_tokens=128,
        )
        with tracer.start_as_current_span("evaluate answer_relevance") as span:
            span.set_attribute("gen_ai.evaluation.name", "answer_relevance")
            content = response["choices"][0]["message"].get("content", "{}")
            try:
                data = json.loads(content)
            except Exception:
                data = {"score": 0.0, "reason": "Invalid evaluator output"}
            span.set_attribute("gen_ai.evaluation.score.value", float(data.get("score", 0.0)))
            span.set_attribute("gen_ai.evaluation.explanation", str(data.get("reason", "")))


async def run_evaluation_background(**kwargs):
    try:
        await maybe_evaluate(**kwargs)
    except Exception:
        logger.exception("Evaluation call failed")
