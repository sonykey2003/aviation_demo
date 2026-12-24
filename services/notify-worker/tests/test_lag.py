from straits_common.chaos import Fault

from worker.lag import apply_lag


def test_lag_slow_and_paused(monkeypatch):
    observed = {"delay": None}

    class _Ctx:
        def __enter__(self):
            return None

        def __exit__(self, *_):
            return False

    def fake_delay(_fault, delay_ms):
        observed["delay"] = delay_ms
        return _Ctx()

    monkeypatch.setattr("worker.lag.chaos_delay", fake_delay)
    slow_fault = Fault("kafka-consumer-lag", "consumerLag", {"mode": "slow", "perMessageDelayMs": 500}, None)
    paused, delay = apply_lag(slow_fault)
    assert paused is False
    assert delay == 500
    assert observed["delay"] == 500

    paused_fault = Fault("kafka-consumer-lag", "consumerLag", {"mode": "paused"}, None)
    paused, delay = apply_lag(paused_fault)
    assert paused is True
    assert delay == 0
