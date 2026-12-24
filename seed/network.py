from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Airport:
    code: str
    name: str
    city: str
    country: str
    utc_offset: str
    region: str
    is_hub: bool = False


@dataclass(frozen=True)
class RoutePlan:
    destination: str
    duration_minutes: int
    aircraft: str
    outbound_flights: tuple[tuple[str, str], ...]  # (flightNo, SIN departure HH:mm)
    days_of_week: str
    theme: str


AIRPORTS: tuple[Airport, ...] = (
    Airport("SIN", "Singapore Changi", "Singapore", "Singapore", "+08:00", "Southeast Asia", True),
    Airport("LHR", "London Heathrow", "London", "United Kingdom", "+00:00", "Europe"),
    Airport("CDG", "Paris Charles de Gaulle", "Paris", "France", "+01:00", "Europe"),
    Airport("FRA", "Frankfurt", "Frankfurt", "Germany", "+01:00", "Europe"),
    Airport("ZRH", "Zurich", "Zurich", "Switzerland", "+01:00", "Europe"),
    Airport("JFK", "New York JFK", "New York", "United States", "-05:00", "Americas"),
    Airport("SFO", "San Francisco", "San Francisco", "United States", "-08:00", "Americas"),
    Airport("SYD", "Sydney Kingsford Smith", "Sydney", "Australia", "+11:00", "Southwest Pacific"),
    Airport("MEL", "Melbourne", "Melbourne", "Australia", "+11:00", "Southwest Pacific"),
    Airport("AKL", "Auckland", "Auckland", "New Zealand", "+13:00", "Southwest Pacific"),
    Airport("NRT", "Tokyo Narita", "Tokyo", "Japan", "+09:00", "North Asia"),
    Airport("HND", "Tokyo Haneda", "Tokyo", "Japan", "+09:00", "North Asia"),
    Airport("ICN", "Seoul Incheon", "Seoul", "South Korea", "+09:00", "North Asia"),
    Airport("HKG", "Hong Kong", "Hong Kong", "Hong Kong SAR", "+08:00", "North Asia"),
    Airport("PVG", "Shanghai Pudong", "Shanghai", "China", "+08:00", "North Asia"),
    Airport("BKK", "Bangkok Suvarnabhumi", "Bangkok", "Thailand", "+07:00", "Southeast Asia"),
    Airport("KUL", "Kuala Lumpur", "Kuala Lumpur", "Malaysia", "+08:00", "Southeast Asia"),
    Airport("CGK", "Jakarta Soekarno-Hatta", "Jakarta", "Indonesia", "+07:00", "Southeast Asia"),
    Airport("DPS", "Bali Denpasar", "Denpasar", "Indonesia", "+08:00", "Southeast Asia"),
    Airport("MNL", "Manila", "Manila", "Philippines", "+08:00", "Southeast Asia"),
    Airport("DEL", "Delhi", "Delhi", "India", "+05:30", "South Asia"),
    Airport("BOM", "Mumbai", "Mumbai", "India", "+05:30", "South Asia"),
    Airport("DXB", "Dubai", "Dubai", "United Arab Emirates", "+04:00", "West Asia"),
    Airport("MLE", "Malé Velana", "Malé", "Maldives", "+05:00", "South Asia"),
)


ROUTES_FROM_SIN: tuple[RoutePlan, ...] = (
    RoutePlan("LHR", 880, "Airbus A350-900", (("SX318", "23:35"), ("SX322", "09:05")), "1234567", "dusk"),
    RoutePlan("CDG", 805, "Airbus A350-900", (("SX334", "23:55"),), "1234567", "dusk"),
    RoutePlan("FRA", 760, "Boeing 777-300ER", (("SX326", "23:10"),), "1234567", "alpine"),
    RoutePlan("ZRH", 775, "Airbus A350-900", (("SX346", "23:20"),), "1234567", "alpine"),
    RoutePlan("JFK", 1110, "Airbus A350-900ULR", (("SX24", "23:45"),), "1234567", "harbour"),
    RoutePlan("SFO", 960, "Airbus A350-900", (("SX32", "09:10"),), "1234567", "harbour"),
    RoutePlan("SYD", 470, "Airbus A380-800", (("SX221", "20:30"), ("SX231", "08:50")), "1234567", "ocean"),
    RoutePlan("MEL", 455, "Airbus A350-900", (("SX217", "21:00"),), "1234567", "ocean"),
    RoutePlan("AKL", 610, "Boeing 787-10", (("SX285", "19:40"),), "135", "aurora"),
    RoutePlan("NRT", 405, "Boeing 787-10", (("SX638", "08:00"),), "1234567", "sakura"),
    RoutePlan("HND", 410, "Boeing 777-300ER", (("SX634", "22:30"),), "1234567", "sakura"),
    RoutePlan("ICN", 395, "Airbus A350-900", (("SX608", "23:00"),), "1234567", "sakura"),
    RoutePlan("HKG", 235, "Airbus A350-900", (("SX856", "07:45"), ("SX866", "15:20")), "1234567", "harbour"),
    RoutePlan("PVG", 325, "Boeing 787-10", (("SX826", "09:20"),), "1234567", "harbour"),
    RoutePlan("BKK", 145, "Boeing 737-8", (("SX976", "07:50"), ("SX982", "17:30")), "1234567", "jungle"),
    RoutePlan("KUL", 65, "Boeing 737-8", (("SX106", "08:15"), ("SX118", "18:40")), "1234567", "jungle"),
    RoutePlan("CGK", 105, "Airbus A350-900", (("SX956", "09:40"),), "1234567", "jungle"),
    RoutePlan("DPS", 160, "Boeing 737-8", (("SX946", "08:30"),), "1234567", "ocean"),
    RoutePlan("MNL", 210, "Airbus A350-900", (("SX916", "10:05"),), "1234567", "ocean"),
    RoutePlan("DEL", 355, "Boeing 787-10", (("SX406", "20:30"),), "1234567", "desert"),
    RoutePlan("BOM", 340, "Airbus A350-900", (("SX424", "21:00"),), "1234567", "desert"),
    RoutePlan("DXB", 445, "Boeing 777-300ER", (("SX494", "21:15"),), "1234567", "desert"),
    RoutePlan("MLE", 270, "Boeing 737-8", (("SX452", "14:10"),), "1234567", "ocean"),
)

