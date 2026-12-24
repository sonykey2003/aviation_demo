from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Request
from opentelemetry import trace
from pydantic import BaseModel, Field

from straits_common.http import ApiError

from .events import build_event, publish
from .seatmap import build_seatmap
from .sessions import create_session, get_session, list_boarding_passes, update_session_status

router = APIRouter(prefix="/api/checkin", tags=["checkin"])


class LookupRequest(BaseModel):
    pnr: str
    lastName: str
    channel: str = "web"


class CompletePassenger(BaseModel):
    passengerId: str
    seat: str = Field(pattern=r"^\d{1,2}[A-Z]$")


class CompleteRequest(BaseModel):
    sessionId: str
    channel: str = "web"
    passengers: list[CompletePassenger]


def _deps(request: Request) -> dict[str, Any]:
    return request.app.state.deps


def _checkin_open(booking: dict[str, Any]) -> bool:
    if booking["status"] == "CANCELLED":
        return False
    departure = datetime.fromisoformat(booking["segments"][0]["departure"])
    return departure >= (datetime.now(departure.tzinfo) - timedelta(hours=24))


@router.post("/lookup")
def lookup(payload: LookupRequest, request: Request, deps: dict[str, Any] = Depends(_deps)):
    booking = deps["booking_client"].get_booking(payload.pnr, payload.lastName)
    segment = booking["segments"][0]
    status = deps["booking_client"].flight_status(segment["flightNo"], segment["date"])
    gate = "TBA"
    if status.get("results"):
        gate = status["results"][0].get("gate", "TBA")
    session_id = create_session(
        deps["sessions_table"],
        booking["pnr"],
        payload.channel,
        [],
        deps["trace_id_fn"](),
        payload.lastName,
    )
    return {
        "sessionId": session_id,
        "pnr": booking["pnr"],
        "checkinOpen": _checkin_open(booking),
        "segment": {
            "segmentId": "S1",
            "flightNo": segment["flightNo"],
            "origin": segment["origin"],
            "destination": segment["destination"],
            "departure": segment["departure"],
            "arrival": segment["arrival"],
            "aircraft": segment["aircraft"],
            "terminal": segment["terminal"],
            "gate": gate,
            "cabin": segment["cabin"],
        },
        "passengers": [
            {
                "passengerId": p["passengerId"],
                "type": p["type"],
                "firstName": p["firstName"],
                "lastName": p["lastName"],
                "seat": p.get("seat"),
                "checkedIn": p.get("checkedIn", False),
            }
            for p in booking["passengers"]
        ],
    }


@router.get("/{pnr}/seatmap")
def seatmap(pnr: str, sessionId: str, request: Request, deps: dict[str, Any] = Depends(_deps)):
    session = get_session(deps["sessions_table"], sessionId)
    if not session:
        raise ApiError(404, "SESSION_NOT_FOUND", "Session not found")
    booking = deps["booking_client"].get_booking(pnr, session.get("lastName", ""))
    segment = booking["segments"][0]
    occupied = {p["seat"] for p in booking["passengers"] if p.get("seat")}
    seatmap_doc = build_seatmap(segment["cabin"], segment["flightNo"], segment["date"], occupied)
    return {
        "pnr": pnr,
        "flightNo": segment["flightNo"],
        "cabin": segment["cabin"],
        "aircraft": segment["aircraft"],
        "columns": seatmap_doc["columns"],
        "rows": seatmap_doc["rows"],
    }


@router.post("/{pnr}/complete", status_code=202)
def complete(pnr: str, payload: CompleteRequest, request: Request, deps: dict[str, Any] = Depends(_deps)):
    session = get_session(deps["sessions_table"], payload.sessionId)
    if not session:
        raise ApiError(404, "SESSION_NOT_FOUND", "Session not found")
    booking = deps["booking_client"].get_booking(pnr, session.get("lastName", ""))
    segment = booking["segments"][0]
    gate = "TBA"
    status = deps["booking_client"].flight_status(segment["flightNo"], segment["date"])
    if status.get("results"):
        gate = status["results"][0].get("gate", "TBA")
    current_span = trace.get_current_span()
    current_span.set_attribute("booking.pnr", pnr)
    current_span.set_attribute("checkin.session_id", payload.sessionId)
    current_span.set_attribute("flight.number", segment["flightNo"])

    passenger_index = {p["passengerId"]: p for p in booking["passengers"]}
    updates = []
    for selected in payload.passengers:
        passenger = deps["booking_client"].checkin_passenger(pnr, selected.passengerId, selected.seat)
        event = build_event(
            booking=booking,
            passenger=passenger,
            seat=selected.seat,
            channel=payload.channel,
            session_id=payload.sessionId,
            gate=gate,
        )
        fault = deps["chaos"].fault("poisonMessage")
        try:
            injected = publish(deps["producer"], deps["topic"], event, fault)
            if injected:
                request.state.chaos_scenario = fault.scenario
        except Exception as exc:
            raise ApiError(503, "SERVICE_UNAVAILABLE", "Unable to publish check-in event") from exc
        deps["checkin_completed_counter"].add(1, {"booking.channel": payload.channel})
        updates.append({"passengerId": selected.passengerId, "seat": selected.seat, "checkedIn": True})
        passenger_index[selected.passengerId]["checkedIn"] = True
        passenger_index[selected.passengerId]["seat"] = selected.seat

    update_session_status(deps["sessions_table"], payload.sessionId, "CHECKED_IN", [u["passengerId"] for u in updates])
    return {
        "pnr": pnr,
        "sessionId": payload.sessionId,
        "status": "PROCESSING",
        "passengers": updates,
        "pollUrl": f"/api/checkin/{pnr}/boarding-passes?sessionId={payload.sessionId}",
        "estimatedSeconds": 5,
    }


@router.get("/{pnr}/boarding-passes")
def boarding_passes(pnr: str, sessionId: str, deps: dict[str, Any] = Depends(_deps)):
    session = get_session(deps["sessions_table"], sessionId)
    if not session:
        raise ApiError(404, "SESSION_NOT_FOUND", "Session not found")
    passenger_ids = set(session.get("passengerIds", []))
    if not passenger_ids:
        return {"pnr": pnr, "status": "NOT_CHECKED_IN", "boardingPasses": []}

    passes = list_boarding_passes(deps["boarding_table"], pnr, passenger_ids)
    if not passes:
        return {"pnr": pnr, "status": "PENDING", "boardingPasses": []}
    status = "READY" if len(passes) == len(passenger_ids) else "PARTIAL"
    return {"pnr": pnr, "status": status, "boardingPasses": passes}
