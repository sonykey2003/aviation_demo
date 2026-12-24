from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from decimal import Decimal, ROUND_HALF_UP


PNR_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def fnv1a32(value: str) -> int:
    h = 0x811C9DC5
    for b in value.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def _is_peak_window(d: date) -> bool:
    md = (d.month, d.day)
    if md >= (12, 15):
        return True
    return md <= (1, 5)


def _date_factor(d: date) -> Decimal:
    factor = Decimal("1.00")
    if d.weekday() in (4, 5, 6):
        factor += Decimal("0.15")
    if _is_peak_window(d):
        factor += Decimal("0.20")
    return factor


def _flight_factor(flight_no: str, flight_date: date) -> Decimal:
    mod = fnv1a32(f"{flight_no}|{flight_date.isoformat()}") % 16
    return Decimal("0.95") + (Decimal(mod) / Decimal("100"))


def round_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Quote:
    price: Decimal
    seats_left: int


def revenue_quote(base_price: Decimal, flight_no: str, flight_date: date, fare_family: str) -> Quote:
    price = round_money(base_price * _date_factor(flight_date) * _flight_factor(flight_no, flight_date))
    seats_left = 1 + (fnv1a32(f"{flight_no}|{flight_date.isoformat()}|{fare_family}") % 9)
    return Quote(price=price, seats_left=seats_left)

