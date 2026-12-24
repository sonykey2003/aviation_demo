from __future__ import annotations

from seed.network import AIRPORTS, ROUTES_FROM_SIN


def test_network_rows() -> None:
    assert len(AIRPORTS) == 24
    assert len(ROUTES_FROM_SIN) == 23
    sin = next(a for a in AIRPORTS if a.code == "SIN")
    assert sin.is_hub is True
    lhr = next(r for r in ROUTES_FROM_SIN if r.destination == "LHR")
    assert ("SX318", "23:35") in lhr.outbound_flights

