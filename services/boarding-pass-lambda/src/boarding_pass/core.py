from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any


def fnv1a32(value: str) -> int:
    h = 0x811C9DC5
    for b in value.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def validate_request(payload: dict[str, Any]) -> tuple[bool, str | None]:
    required = ["messageType", "eventId", "pnr", "passengerId", "passengerName", "segment", "seat", "sessionId"]
    for key in required:
        if key not in payload:
            return False, f"missing required field: {key}"
    if payload.get("messageType") != "boarding-pass.requested":
        return False, "invalid messageType"
    return True, None


def _cabin_letter(cabin: str) -> str:
    return {"first": "F", "business": "J", "premium_economy": "W", "economy": "Y"}.get(cabin, "Y")


def _zone(cabin: str) -> str:
    if cabin in {"first", "business"}:
        return "1"
    if cabin == "premium_economy":
        return "2"
    return "3"


def _sequence(pnr: str, passenger_id: str) -> str:
    return f"{1 + fnv1a32(f'{pnr}|{passenger_id}') % 300:03d}"


def build_barcode(payload: dict[str, Any], sequence: str) -> str:
    segment = payload["segment"]
    flight_no_digits = "".join([c for c in segment["flightNo"] if c.isdigit()]).zfill(4)
    departure = datetime.fromisoformat(segment["departure"])
    doy = f"{departure.timetuple().tm_yday:03d}"
    seat_digits = "".join([c for c in payload["seat"] if c.isdigit()]).zfill(3)
    seat_letter = "".join([c for c in payload["seat"] if c.isalpha()]).upper()[:1]
    seat = f"{seat_digits}{seat_letter}".ljust(4)
    name = payload["passengerName"][:20].ljust(20)
    cabin_letter = _cabin_letter(segment["cabin"])
    return (
        f"M1{name} E{payload['pnr']} {segment['origin']}{segment['destination']}SX "
        f"{flight_no_digits} {doy}{cabin_letter}{seat}{sequence.zfill(4)} 100"
    )


def build_boarding_pass(payload: dict[str, Any], trace_id: str) -> dict[str, Any]:
    segment = payload["segment"]
    departure = datetime.fromisoformat(segment["departure"])
    boarding_time = (departure - timedelta(minutes=40)).isoformat()
    sequence = _sequence(payload["pnr"], payload["passengerId"])
    issued_at = datetime.utcnow().replace(microsecond=0).isoformat() + "Z"
    return {
        "pnr": payload["pnr"],
        "passengerId": payload["passengerId"],
        "passengerName": payload["passengerName"],
        "flightNo": segment["flightNo"],
        "origin": segment["origin"],
        "destination": segment["destination"],
        "departure": segment["departure"],
        "boardingTime": boarding_time,
        "gate": segment.get("gate", "TBA"),
        "terminal": segment.get("terminal", "1"),
        "seat": payload["seat"],
        "cabin": segment["cabin"],
        "zone": _zone(segment["cabin"]),
        "sequence": sequence,
        "barcodeData": build_barcode(payload, sequence),
        "issuedAt": issued_at,
        "issuedBy": "boarding-pass-lambda",
        "eventId": payload["eventId"],
        "traceId": trace_id,
        "sessionId": payload["sessionId"],
        "expiresAt": int(datetime.utcnow().timestamp()) + 30 * 24 * 3600,
    }
