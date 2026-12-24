from __future__ import annotations

from straits_common.ids import fnv1a32


LAYOUTS = {
    "first": {"rows": range(1, 3), "columns": ["A", None, "D", "F", None, "K"]},
    "business": {"rows": range(11, 19), "columns": ["A", None, "D", "F", None, "K"]},
    "premium_economy": {"rows": range(21, 27), "columns": ["A", "C", None, "D", "E", "F", "G", None, "H", "K"]},
    "economy": {"rows": range(31, 46), "columns": ["A", "B", "C", None, "D", "E", "F", None, "G", "H", "K"]},
}


def _seat_type(columns: list[str | None], index: int) -> str:
    if columns[index] is None:
        return "middle"
    left = columns[index - 1] if index > 0 else None
    right = columns[index + 1] if index < len(columns) - 1 else None
    if left is None or right is None:
        return "aisle"
    if index == 0 or index == len(columns) - 1:
        return "window"
    return "middle"


def build_seatmap(cabin: str, flight_no: str, date: str, occupied_by_booking: set[str]) -> dict:
    layout = LAYOUTS[cabin]
    columns = layout["columns"]
    first_row = min(layout["rows"])
    rows = []
    for row_number in layout["rows"]:
        seats = []
        for idx, col in enumerate(columns):
            if col is None:
                seats.append(None)
                continue
            seat = f"{row_number}{col}"
            occupied = fnv1a32(f"{flight_no}|{date}|{seat}") % 100 < 40
            if seat in occupied_by_booking:
                occupied = True
            seats.append(
                {
                    "seat": seat,
                    "status": "occupied" if occupied else "available",
                    "type": _seat_type(columns, idx),
                    "extraLegroom": row_number == first_row,
                }
            )
        rows.append({"row": row_number, "seats": seats})
    return {"columns": columns, "rows": rows}
