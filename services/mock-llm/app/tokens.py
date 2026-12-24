from __future__ import annotations

import math


def estimate_tokens(text: str) -> int:
    return max(1, math.ceil(len(text) / 4))
