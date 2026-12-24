from __future__ import annotations

import json
import re
from datetime import date, timedelta
from typing import Any


CITY_TO_CODE = {
    "auckland": "AKL",
    "bali": "DPS",
    "bangkok": "BKK",
    "delhi": "DEL",
    "denpasar": "DPS",
    "dubai": "DXB",
    "frankfurt": "FRA",
    "hong kong": "HKG",
    "jakarta": "CGK",
    "kuala lumpur": "KUL",
    "london": "LHR",
    "maldives": "MLE",
    "male": "MLE",
    "manila": "MNL",
    "melbourne": "MEL",
    "mumbai": "BOM",
    "new york": "JFK",
    "paris": "CDG",
    "san francisco": "SFO",
    "seoul": "ICN",
    "shanghai": "PVG",
    "singapore": "SIN",
    "sydney": "SYD",
    "zurich": "ZRH",
    "tokyo": "NRT",
}


def _extract_flight_no(message: str) -> str:
    m = re.search(r"\bsx\s?(\d{1,4})\b", message.lower())
    if not m:
        return "SX318"
    return f"SX{m.group(1)}"


def _extract_date(message: str) -> str:
    m = re.search(r"\d{4}-\d{2}-\d{2}", message)
    if m:
        return m.group(0)
    return date.today().isoformat()


def _extract_route(message: str) -> tuple[str, str]:
    lower = message.lower()
    origin = "SIN"
    destination = "NRT" if "tokyo" in lower else "LHR"
    for city, code in CITY_TO_CODE.items():
        if f"from {city}" in lower:
            origin = code
        if f"to {city}" in lower:
            destination = code
    return origin, destination


def choose_tool(message: str) -> tuple[str, dict[str, Any]] | None:
    lower = message.lower()
    if re.search(r"\bsx\s?\d{1,4}\b", lower) or any(t in lower for t in ["status", "on time", "delayed"]):
        return "get_flight_status", {"flightNo": _extract_flight_no(message), "date": _extract_date(message)}
    if any(t in lower for t in ["baggage", "luggage", "lounge", "check-in", "policy", "allowance"]):
        return "search_knowledge_base", {"query": message}
    if any(t in lower for t in ["miles", "points", "balance"]):
        return "get_member_miles", {}
    if any(t in lower for t in ["flights from", "fly to", "find flights", "to tokyo"]):
        origin, destination = _extract_route(message)
        flight_date = _extract_date(message)
        if flight_date == date.today().isoformat():
            flight_date = (date.today() + timedelta(days=7)).isoformat()
        return "search_flights", {"origin": origin, "destination": destination, "date": flight_date, "cabin": "economy"}
    return None


def summarize_tool_results(messages: list[dict[str, Any]]) -> str:
    tool_messages = [m for m in messages if m.get("role") == "tool"]
    if not tool_messages:
        return "I can help with flight status, flight search, baggage policy, and StraitsMiles balance."
    parts = []
    for msg in tool_messages[-3:]:
        name = msg.get("name")
        try:
            data = json.loads(msg.get("content") or "{}")
        except Exception:
            data = {}
        if name == "get_flight_status":
            result = (data.get("results") or [{}])[0]
            parts.append(
                f"{result.get('flightNo', 'Flight')} is {str(result.get('status', 'UNKNOWN')).replace('_', ' ').lower()} with gate {result.get('gate', 'TBA')}."
            )
        elif name == "search_knowledge_base":
            first = (data.get("results") or [{}])[0]
            parts.append(f"From policy {first.get('title', 'knowledge base')}: {first.get('snippet', '')[:120]}")
        elif name == "get_member_miles":
            if data.get("loggedIn"):
                parts.append(f"Your balance is {data.get('milesBalance', 0)} miles at {data.get('tier', 'unknown')} tier.")
            else:
                parts.append("I need you to log in to view your StraitsMiles balance.")
        elif name == "search_flights":
            flights = data.get("flights", [])
            if flights:
                f0 = flights[0]
                parts.append(
                    f"I found flights such as {f0.get('flightNo', 'SX318')} from {f0.get('origin')} to {f0.get('destination')}."
                )
    return " ".join(parts) or "I can help with flight and policy questions."
