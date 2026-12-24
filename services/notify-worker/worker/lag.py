from __future__ import annotations

from straits_common.chaos import Fault, chaos_delay


def apply_lag(fault: Fault | None) -> tuple[bool, int]:
    if not fault:
        return False, 0
    mode = str(fault.params.get("mode", "slow"))
    if mode == "paused":
        return True, 0
    delay_ms = int(fault.params.get("perMessageDelayMs", 0))
    if delay_ms > 0:
        with chaos_delay(fault, delay_ms):
            pass
    return False, delay_ms
