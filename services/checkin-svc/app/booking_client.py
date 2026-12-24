from __future__ import annotations

from typing import Any

import httpx

from straits_common.http import ApiError


class BookingClient:
    def __init__(self, base_url: str):
        self._client = httpx.Client(base_url=base_url.rstrip("/"), timeout=3.0)

    def get_booking(self, pnr: str, last_name: str) -> dict[str, Any]:
        try:
            response = self._client.get(f"/api/bookings/{pnr}", params={"lastName": last_name})
        except httpx.TimeoutException as exc:
            raise ApiError(504, "UPSTREAM_TIMEOUT", "Booking service timed out", {"upstream": "booking-svc"}) from exc
        except httpx.RequestError as exc:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"}) from exc
        if response.status_code == 404:
            raise ApiError(404, "BOOKING_NOT_FOUND", "Booking not found")
        if response.status_code >= 400:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"})
        return response.json()

    def flight_status(self, flight_no: str, date: str) -> dict[str, Any]:
        try:
            response = self._client.get("/api/flights/status", params={"flightNo": flight_no, "date": date})
        except httpx.TimeoutException as exc:
            raise ApiError(504, "UPSTREAM_TIMEOUT", "Booking service timed out", {"upstream": "booking-svc"}) from exc
        except httpx.RequestError as exc:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"}) from exc
        if response.status_code >= 400:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"})
        return response.json()

    def checkin_passenger(self, pnr: str, passenger_id: str, seat: str) -> dict[str, Any]:
        try:
            response = self._client.post(
                f"/internal/bookings/{pnr}/passengers/{passenger_id}/checkin",
                json={"seat": seat},
            )
        except httpx.TimeoutException as exc:
            raise ApiError(504, "UPSTREAM_TIMEOUT", "Booking service timed out", {"upstream": "booking-svc"}) from exc
        except httpx.RequestError as exc:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"}) from exc
        if response.status_code == 404:
            raise ApiError(404, "BOOKING_NOT_FOUND", "Booking not found")
        if response.status_code == 409:
            raise ApiError(409, "SEAT_TAKEN", "Seat is no longer available")
        if response.status_code >= 400:
            raise ApiError(502, "UPSTREAM_ERROR", "Booking service failed", {"upstream": "booking-svc"})
        return response.json()
