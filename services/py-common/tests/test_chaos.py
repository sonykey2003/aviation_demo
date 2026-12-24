from straits_common.chaos import ChaosClient, should_inject


class FakeClock:
    def __init__(self):
        self.value = 0.0

    def __call__(self):
        return self.value

    def advance(self, seconds: float):
        self.value += seconds


def test_should_inject_edges():
    assert should_inject(0) is False
    assert should_inject(1) is True


def test_chaos_client_fresh_stale_and_callbacks():
    clock = FakeClock()
    events = []

    def fake_get(_url: str, _timeout: float):
        return {
            "faults": {
                "slowSql": {
                    "enabled": True,
                    "scenario": "booking-slow-sql",
                    "params": {"delayMs": 1000},
                    "activeSince": "2026-01-01T00:00:00.000Z",
                }
            }
        }

    client = ChaosClient(
        service="booking-svc",
        base_url="http://chaos-control:8090",
        poll_interval_ms=5000,
        stale_after_ms=15000,
        http_get=fake_get,
        clock=clock,
    )
    client.on_change(lambda old, new: events.append((old, new)))

    client.poll_once()
    assert client.fault("slowSql") is not None
    assert client.active_scenarios() == ["booking-slow-sql"]
    assert events

    clock.advance(16)
    assert client.fault("slowSql") is None
    assert client.active_scenarios() == []
