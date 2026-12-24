from __future__ import annotations

import json
import os
from typing import Any

import httpx
from opentelemetry import trace

from .retrieval import search_kb


TOOL_SCHEMAS = [
    {
        "type": "function",
        "function": {
            "name": "get_flight_status",
            "description": "Get status for a flight number on a date",
            "parameters": {
                "type": "object",
                "properties": {"flightNo": {"type": "string"}, "date": {"type": "string"}},
                "required": ["flightNo"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_flights",
            "description": "Search flights by route and date",
            "parameters": {
                "type": "object",
                "properties": {
                    "origin": {"type": "string"},
                    "destination": {"type": "string"},
                    "date": {"type": "string"},
                    "cabin": {"type": "string"},
                },
                "required": ["origin", "destination", "date"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_knowledge_base",
            "description": "Search Straits Air policies",
            "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_member_miles",
            "description": "Get currently logged-in member balance",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]


async def execute_tool(
    *,
    name: str,
    args: dict[str, Any],
    booking_url: str,
    loyalty_url: str,
    kb_docs: list,
    authorization: str | None,
) -> dict[str, Any]:
    timeout = 3.0
    async with httpx.AsyncClient(timeout=timeout) as client:
        if name == "get_flight_status":
            response = await client.get(
                f"{booking_url}/api/flights/status",
                params={"flightNo": args.get("flightNo"), "date": args.get("date")},
            )
            response.raise_for_status()
            return response.json()
        if name == "search_flights":
            response = await client.get(
                f"{booking_url}/api/flights/search",
                params={
                    "from": args.get("origin"),
                    "to": args.get("destination"),
                    "date": args.get("date"),
                    "cabin": args.get("cabin", "economy"),
                    "adults": 1,
                    "children": 0,
                    "infants": 0,
                    "redeem": "false",
                },
            )
            response.raise_for_status()
            data = response.json()
            data["flights"] = data.get("flights", [])[:3]
            return data
        if name == "search_knowledge_base":
            tracer = trace.get_tracer("assistant-svc")
            with tracer.start_as_current_span("knowledge_base.search") as span:
                span.set_attribute("db.system.name", "straits-kb")
                span.set_attribute("db.operation.name", "search")
                span.set_attribute("db.operation", "search")
                results = search_kb(kb_docs, args.get("query", ""), limit=3)
                span.set_attribute(
                    "retrieval.documents",
                    json.dumps(
                        [{"id": item.get("id"), "title": item.get("title"), "score": item.get("score")} for item in results],
                        ensure_ascii=True,
                    ),
                )
            return {"results": results}
        if name == "get_member_miles":
            if not authorization:
                return {"loggedIn": False, "message": "User is not logged in"}
            response = await client.get(f"{loyalty_url}/api/loyalty/me", headers={"Authorization": authorization})
            if response.status_code == 401:
                return {"loggedIn": False, "message": "User session is not valid"}
            response.raise_for_status()
            member = response.json()
            return {"loggedIn": True, "memberId": member.get("memberId"), "milesBalance": member.get("milesBalance"), "tier": member.get("tier")}
    return {"error": f"Unknown tool: {name}"}


def parse_tool_args(arguments: str) -> dict[str, Any]:
    if not arguments:
        return {}
    try:
        return json.loads(arguments)
    except Exception:
        return {}
