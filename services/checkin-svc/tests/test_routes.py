from fastapi import FastAPI
from fastapi.testclient import TestClient

from straits_common.http import TraceHeadersMiddleware, install_error_handlers

from app.routes import router


class FakeBookingClient:
    def __init__(self):
        self.booking = {
            "pnr": "K7Q2XZ",
            "status": "CONFIRMED",
            "segments": [
                {
                    "segmentId": "S1",
                    "flightNo": "SX318",
                    "date": "2026-12-28",
                    "origin": "SIN",
                    "destination": "LHR",
                    "departure": "2026-12-28T23:35:00+08:00",
                    "arrival": "2026-12-29T06:15:00+00:00",
                    "aircraft": "Airbus A350-900",
                    "terminal": "3",
                    "cabin": "economy",
                }
            ],
            "passengers": [
                {
                    "passengerId": "P1",
                    "type": "adult",
                    "title": "MS",
                    "firstName": "Mei Ling",
                    "lastName": "Tan",
                    "memberId": "SM10000001",
                    "seat": None,
                    "checkedIn": False,
                }
            ],
        }

    def get_booking(self, pnr, last_name):
        assert pnr == "K7Q2XZ"
        assert last_name.lower() == "tan"
        return self.booking

    def flight_status(self, _flight_no, _date):
        return {"results": [{"gate": "B6"}]}

    def checkin_passenger(self, _pnr, passenger_id, seat):
        passenger = dict(self.booking["passengers"][0])
        passenger["passengerId"] = passenger_id
        passenger["seat"] = seat
        passenger["checkedIn"] = True
        return passenger


class _Future:
    def get(self, timeout=0):
        return None


class FakeProducer:
    def send(self, *args, **kwargs):
        return _Future()


class FakeChaos:
    def fault(self, _flag):
        return None

    def active_scenarios(self):
        return []


class FakeCounter:
    def add(self, *_args, **_kwargs):
        return None


class FakeTable:
    def __init__(self):
        self.items = {}

    def put_item(self, Item):
        self.items[Item["sessionId"]] = Item

    def get_item(self, Key):
        return {"Item": self.items.get(Key["sessionId"])} if Key["sessionId"] in self.items else {}

    def update_item(self, Key, **kwargs):
        item = self.items[Key["sessionId"]]
        item["status"] = kwargs["ExpressionAttributeValues"][":status"]
        if ":passengerIds" in kwargs["ExpressionAttributeValues"]:
            item["passengerIds"] = kwargs["ExpressionAttributeValues"][":passengerIds"]

    def query(self, **kwargs):
        return {"Items": []}


def _app():
    app = FastAPI()
    app.add_middleware(TraceHeadersMiddleware, service_name="checkin-svc")
    install_error_handlers(app, "checkin-svc")
    app.include_router(router)
    boarding_table = FakeTable()
    app.state.deps = {
        "topic": "checkin.completed",
        "producer": FakeProducer(),
        "checkin_completed_counter": FakeCounter(),
        "booking_client": FakeBookingClient(),
        "sessions_table": FakeTable(),
        "boarding_table": boarding_table,
        "chaos": FakeChaos(),
        "trace_id_fn": lambda: "0" * 32,
    }
    return app


def test_lookup_complete_and_boarding_pass_status_flow():
    client = TestClient(_app())
    lookup = client.post("/api/checkin/lookup", json={"pnr": "K7Q2XZ", "lastName": "Tan", "channel": "web"})
    assert lookup.status_code == 200
    session_id = lookup.json()["sessionId"]

    seatmap = client.get(f"/api/checkin/K7Q2XZ/seatmap?sessionId={session_id}")
    assert seatmap.status_code == 200
    assert len(seatmap.json()["rows"]) > 0

    before_complete = client.get(f"/api/checkin/K7Q2XZ/boarding-passes?sessionId={session_id}")
    assert before_complete.status_code == 200
    assert before_complete.json()["status"] == "NOT_CHECKED_IN"

    complete = client.post(
        "/api/checkin/K7Q2XZ/complete",
        json={"sessionId": session_id, "channel": "web", "passengers": [{"passengerId": "P1", "seat": "32A"}]},
    )
    assert complete.status_code == 202

    pending = client.get(f"/api/checkin/K7Q2XZ/boarding-passes?sessionId={session_id}")
    assert pending.status_code == 200
    assert pending.json()["status"] == "PENDING"

    client.app.state.deps["boarding_table"].items["bp1"] = {
        "pnr": "K7Q2XZ",
        "passengerId": "P1",
        "seat": "32A",
    }
    client.app.state.deps["boarding_table"].query = lambda **kwargs: {"Items": list(client.app.state.deps["boarding_table"].items.values())}
    ready = client.get(f"/api/checkin/K7Q2XZ/boarding-passes?sessionId={session_id}")
    assert ready.status_code == 200
    assert ready.json()["status"] == "READY"
