from app.seatmap import build_seatmap


def test_economy_layout_and_deterministic_occupancy():
    seatmap = build_seatmap("economy", "SX318", "2026-12-28", {"32A"})
    assert seatmap["columns"] == ["A", "B", "C", None, "D", "E", "F", None, "G", "H", "K"]
    first_row = seatmap["rows"][0]
    assert first_row["row"] == 31
    assert first_row["seats"][0]["extraLegroom"] is True
    found = [s for row in seatmap["rows"] for s in row["seats"] if s and s["seat"] == "32A"][0]
    assert found["status"] == "occupied"
