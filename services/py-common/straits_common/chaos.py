from __future__ import annotations

import random
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Callable

import httpx
from opentelemetry import trace
from opentelemetry.trace import Span


@dataclass(frozen=True)
class Fault:
    scenario: str
    flag_key: str
    params: dict[str, Any]
    active_since: str | None


class ChaosClient:
    def __init__(
        self,
        service: str,
        base_url: str,
        poll_interval_ms: int,
        stale_after_ms: int,
        http_get: Callable[[str, float], dict[str, Any]] | None = None,
        clock: Callable[[], float] | None = None,
    ):
        self._service = service
        self._url = f"{base_url.rstrip('/')}/api/chaos/flags/{service}"
        self._poll_interval = max(0.1, poll_interval_ms / 1000)
        self._stale_after = stale_after_ms / 1000
        self._clock = clock or time.monotonic
        self._http_get = http_get or self._default_http_get
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self._lock = threading.RLock()
        self._faults: dict[str, Fault] = {}
        self._last_ok: float | None = None
        self._listeners: list[Callable[[list[str], list[str]], None]] = []

    @staticmethod
    def _default_http_get(url: str, timeout: float) -> dict[str, Any]:
        with httpx.Client(timeout=timeout) as client:
            response = client.get(url)
            response.raise_for_status()
            return response.json()

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name=f"chaos-{self._service}")
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)

    def on_change(self, callback: Callable[[list[str], list[str]], None]) -> None:
        with self._lock:
            self._listeners.append(callback)

    def poll_once(self) -> None:
        previous = self.active_scenarios()
        payload = self._http_get(self._url, 1.0)
        faults: dict[str, Fault] = {}
        for flag_key, value in payload.get("faults", {}).items():
            if not isinstance(value, dict):
                continue
            if bool(value.get("enabled")):
                faults[flag_key] = Fault(
                    scenario=str(value.get("scenario", "")),
                    flag_key=flag_key,
                    params=dict(value.get("params", {})),
                    active_since=value.get("activeSince"),
                )
        with self._lock:
            self._faults = faults
            self._last_ok = self._clock()
            listeners = list(self._listeners)
        current = self.active_scenarios()
        if current != previous:
            for callback in listeners:
                callback(previous, current)

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                self.poll_once()
            except Exception:
                pass
            self._stop.wait(self._poll_interval)

    def _fresh(self) -> bool:
        with self._lock:
            if self._last_ok is None:
                return False
            return (self._clock() - self._last_ok) <= self._stale_after

    def fault(self, flag_key: str) -> Fault | None:
        if not self._fresh():
            return None
        with self._lock:
            return self._faults.get(flag_key)

    def active_scenarios(self) -> list[str]:
        if not self._fresh():
            return []
        with self._lock:
            return sorted([fault.scenario for fault in self._faults.values() if fault.scenario])


def should_inject(probability: float, rng: Callable[[], float] | None = None) -> bool:
    if probability <= 0:
        return False
    if probability >= 1:
        return True
    rand = rng or random.random
    return rand() < probability


def mark_span(span: Span, fault: Fault, **params: Any) -> None:
    span.set_attribute("chaos.scenario", fault.scenario)
    span.set_attribute("chaos.injected", True)
    span.set_attribute("chaos.fault", fault.flag_key)
    for key, value in params.items():
        span.set_attribute(f"chaos.param.{key}", value)


@contextmanager
def chaos_delay(fault: Fault, delay_ms: int):
    tracer = trace.get_tracer("straits_common.chaos")
    with tracer.start_as_current_span("chaos.inject") as span:
        mark_span(span, fault, delay_ms=delay_ms)
        time.sleep(max(delay_ms, 0) / 1000)
        yield
