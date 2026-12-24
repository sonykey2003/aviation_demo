from __future__ import annotations

from typing import Any

import httpx


class LlmClient:
    def __init__(self, base_url: str, api_key: str, timeout_ms: int):
        self._client = httpx.AsyncClient(base_url=base_url.rstrip("/"), timeout=timeout_ms / 1000)
        self._api_key = api_key

    async def chat(
        self,
        *,
        model: str,
        messages: list[dict[str, Any]],
        tools: list[dict[str, Any]],
        timeout_ms: int,
        max_tokens: int,
    ) -> dict[str, Any]:
        response = await self._client.post(
            "/chat/completions",
            headers={"Authorization": f"Bearer {self._api_key}"},
            json={
                "model": model,
                "messages": messages,
                "tools": tools,
                "tool_choice": "auto",
                "max_tokens": max_tokens,
                "temperature": 0.2,
            },
            timeout=timeout_ms / 1000,
        )
        response.raise_for_status()
        return response.json()
