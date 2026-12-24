from __future__ import annotations

from datetime import date

from seed.fares import PNR_ALPHABET
from seed.generator import generate_data


def test_demo_members_exact() -> None:
    data = generate_data(date(2026, 12, 24), "Straits2026!")
    members = data["loyaltySeed"]["members"]
    expected = [
        ("SM10000001", "Mei Ling", "Tan", "navigator", 128450),
        ("SM10000002", "Arjun", "Raman", "meridian", 412300),
        ("SM10000003", "Siti", "Rahman", "voyager", 46800),
        ("SM10000004", "James", "Wong", "explorer", 8200),
        ("SM10000005", "Olivia", "Chen", "explorer", 152000),
    ]
    for idx, (mid, first, last, tier, miles) in enumerate(expected):
        assert members[idx]["memberId"] == mid
        assert members[idx]["firstName"] == first
        assert members[idx]["lastName"] == last
        assert members[idx]["tier"] == tier
        assert members[idx]["milesBalance"] == miles
    assert len(members) == 50


def test_demo_pnrs_present() -> None:
    data = generate_data(date(2026, 12, 24), "Straits2026!")
    bookings = data["bookingSeed"]["bookings"]
    pnr_set = {b["pnr"] for b in bookings}
    for pnr in ("K7Q2XZ", "M3P8RA", "B9T4WK", "H5N2CJ", "Z8F6LD", "G4V7YP"):
        assert pnr in pnr_set
    assert len(bookings) == 130
    for pnr in pnr_set:
        assert len(pnr) == 6
        assert all(ch in PNR_ALPHABET for ch in pnr)


def test_demo_pnr_contract_details() -> None:
    data = generate_data(date(2026, 12, 24), "Straits2026!")
    by_pnr = {booking["pnr"]: booking for booking in data["bookingSeed"]["bookings"]}

    assert [segment["segmentId"] for segment in by_pnr["M3P8RA"]["segments"]] == ["S1", "S2"]
    assert [pax["passengerId"] for pax in by_pnr["B9T4WK"]["passengers"]] == ["P1", "P2"]
    assert by_pnr["B9T4WK"]["passengers"][1]["type"] == "child"
    assert by_pnr["K7Q2XZ"]["contact"]["email"] == "mei.tan@example.com"
    assert by_pnr["M3P8RA"]["contact"]["email"] == "arjun.raman@example.com"
    assert by_pnr["B9T4WK"]["contact"]["email"] == "siti.rahman@example.com"


def test_loyalty_activity_deterministic_and_member_linked() -> None:
    data = generate_data(date(2026, 12, 24), "Straits2026!")
    data_again = generate_data(date(2026, 12, 24), "Straits2026!")

    by_pnr = {booking["pnr"]: booking for booking in data["bookingSeed"]["bookings"]}
    by_member = {member["memberId"]: member for member in data["loyaltySeed"]["members"]}

    activity = data["loyaltySeed"]["activity"]
    activity_again = data_again["loyaltySeed"]["activity"]
    assert [item["date"] for item in activity] == [item["date"] for item in activity_again]
    assert all("SIN-UNK" not in item["description"] for item in activity)
    assert all(item["description"] for item in activity)

    for item in activity:
        pnr = item["pnr"]
        if pnr is None:
            continue
        booking = by_pnr[pnr]
        member_id = item["memberId"]
        lead = next((p for p in booking["passengers"] if p["memberId"] == member_id), None)
        assert lead is not None, f"activity for {member_id} linked to non-member booking {pnr}"
        assert by_member[member_id]["memberId"] == member_id


def test_payload_shape_keys() -> None:
    data = generate_data(date(2026, 12, 24), "pw")
    assert {"airports", "schedules", "bookings"} == set(data["bookingSeed"].keys())
    assert {"routeFares", "deals"} == set(data["faresSeed"].keys())
    assert {"members", "activity"} == set(data["loyaltySeed"].keys())
    assert len(data["kioskSessions"]) == 200

