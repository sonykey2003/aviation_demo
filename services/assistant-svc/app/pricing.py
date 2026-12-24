from __future__ import annotations


def compute_cost(input_tokens: int, output_tokens: int, price_in: float, price_out: float) -> float:
    value = (input_tokens / 1000.0) * price_in + (output_tokens / 1000.0) * price_out
    return round(value, 6)
