from boarding_pass.core import build_barcode, build_boarding_pass


def _payload(cabin="economy"):
    return {
        "messageType": "boarding-pass.requested",
        "eventId": "evt_1",
        "pnr": "K7Q2XZ",
        "passengerId": "P1",
        "passengerName": "TAN/MEI LING MS",
        "segment": {
            "flightNo": "SX318",
            "date": "2026-12-28",
            "origin": "SIN",
            "destination": "LHR",
            "departure": "2026-12-28T23:35:00+08:00",
            "gate": "B6",
            "terminal": "3",
            "cabin": cabin,
        },
        "seat": "32A",
        "sessionId": "cs_1",
    }


def test_boarding_pass_fields():
    bp = build_boarding_pass(_payload(), "4bf92f3577b34da6a3ce929d0e0e4736")
    assert bp["zone"] == "3"
    assert bp["sequence"].isdigit()
    assert bp["barcodeData"].startswith("M1")
    assert "T22:55:00+08:00" in bp["boardingTime"]


def test_barcode_contains_flight_digits():
    code = build_barcode(_payload("business"), "042")
    assert "0318" in code
    assert "J" in code
