from __future__ import annotations

from datetime import date
from decimal import Decimal

from seed.fares import fnv1a32, revenue_quote
from seed.generator import generate_data


def test_fnv_vectors() -> None:
    assert fnv1a32("") == 2166136261
    assert fnv1a32("K7Q2XZ") == 2802742022
    assert fnv1a32("SX318|2026-12-28") == 31329473
    assert fnv1a32("SX318|2026-12-28|value") == 3738803164


def test_revenue_quote_vector() -> None:
    q = revenue_quote(Decimal("1000.00"), "SX318", date(2026, 12, 28), "value")
    assert q.price == Decimal("1152.00")
    assert q.seats_left == 8


def test_route_fares_and_deals_counts() -> None:
    data = generate_data(date(2026, 12, 24), "Straits2026!")
    assert len(data["faresSeed"]["routeFares"]) == 828
    assert len(data["faresSeed"]["deals"]) == 8

