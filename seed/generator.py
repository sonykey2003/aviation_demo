from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Any

from .fares import PNR_ALPHABET, fnv1a32, revenue_quote, round_money
from .names import FIRST_NAMES, LAST_NAMES
from .network import AIRPORTS, ROUTES_FROM_SIN


REGION_PRICE = {
    "Southeast Asia": Decimal("188.00"),
    "North Asia": Decimal("388.00"),
    "South Asia": Decimal("388.00"),
    "West Asia": Decimal("688.00"),
    "Southwest Pacific": Decimal("588.00"),
    "Europe": Decimal("988.00"),
    "Americas": Decimal("1288.00"),
}

SAVER_MILES_BASE = {
    "Southeast Asia": 7500,
    "North Asia": 17500,
    "South Asia": 17500,
    "West Asia": 27500,
    "Southwest Pacific": 28000,
    "Europe": 38500,
    "Americas": 48500,
}

REVENUE_MULTIPLIERS = {
    ("economy", "lite"): Decimal("1.00"),
    ("economy", "value"): Decimal("1.18"),
    ("economy", "standard"): Decimal("1.42"),
    ("economy", "flexi"): Decimal("1.85"),
    ("premium_economy", "standard"): Decimal("2.20"),
    ("premium_economy", "flexi"): Decimal("2.80"),
    ("business", "standard"): Decimal("4.00"),
    ("business", "flexi"): Decimal("5.20"),
    ("first", "standard"): Decimal("7.50"),
    ("first", "flexi"): Decimal("9.00"),
}

AWARD_MULTIPLIERS = {
    ("economy", "saver"): Decimal("1.0"),
    ("economy", "advantage"): Decimal("1.8"),
    ("premium_economy", "saver"): Decimal("1.45"),
    ("premium_economy", "advantage"): Decimal("2.3"),
    ("business", "saver"): Decimal("2.4"),
    ("business", "advantage"): Decimal("3.6"),
    ("first", "saver"): Decimal("3.4"),
    ("first", "advantage"): Decimal("4.6"),
}

MILES_EARN_FACTOR = {
    ("economy", "lite"): Decimal("0.25"),
    ("economy", "value"): Decimal("0.5"),
    ("economy", "standard"): Decimal("0.75"),
    ("economy", "flexi"): Decimal("1.0"),
    ("premium_economy", "standard"): Decimal("1.1"),
    ("premium_economy", "flexi"): Decimal("1.25"),
    ("business", "standard"): Decimal("1.25"),
    ("business", "flexi"): Decimal("1.5"),
    ("first", "standard"): Decimal("1.5"),
    ("first", "flexi"): Decimal("1.75"),
}

TITLES = ["MR", "MS", "MRS", "DR"]
CHANNELS = ["web", "mobile", "kiosk", "loadgen"]
CABINS = ["economy", "premium_economy", "business", "first"]


def _tz(offset: str) -> timezone:
    sign = 1 if offset[0] == "+" else -1
    hh, mm = offset[1:].split(":")
    return timezone(sign * timedelta(hours=int(hh), minutes=int(mm)))


def _as_local_iso(dt: datetime) -> str:
    return dt.isoformat(timespec="minutes")


def _new_id(prefix: str, i: int, width: int = 26) -> str:
    return f"{prefix}{i:0{width-1}d}"


@dataclass(frozen=True)
class Schedule:
    flight_no: str
    origin: str
    destination: str
    departure_time: str
    duration_minutes: int
    aircraft: str
    days_of_week: str
    terminal: str
    gate_prefix: str


def _terminal_for(origin: str, flight_no: str) -> str:
    if origin == "SIN":
        digits = int("".join(ch for ch in flight_no if ch.isdigit()))
        return "3" if digits % 2 == 0 else "2"
    return "1"


def _gate_prefix(flight_no: str) -> str:
    return "ABCDEF"[fnv1a32(flight_no) % 6]


def _round_to_five_minutes(dt: datetime) -> datetime:
    minute = ((dt.minute + 2) // 5) * 5
    if minute >= 60:
        dt = dt.replace(minute=0, second=0, microsecond=0) + timedelta(hours=1)
    return dt.replace(minute=minute, second=0, microsecond=0)


def _build_schedules() -> list[Schedule]:
    airports = {a.code: a for a in AIRPORTS}
    out: list[Schedule] = []
    for route in ROUTES_FROM_SIN:
        for flight_no, dep_hm in route.outbound_flights:
            out.append(
                Schedule(
                    flight_no=flight_no,
                    origin="SIN",
                    destination=route.destination,
                    departure_time=dep_hm,
                    duration_minutes=route.duration_minutes,
                    aircraft=route.aircraft,
                    days_of_week=route.days_of_week,
                    terminal=_terminal_for("SIN", flight_no),
                    gate_prefix=_gate_prefix(flight_no),
                )
            )
            dep_hour, dep_min = map(int, dep_hm.split(":"))
            dep_local = datetime.combine(date(2026, 12, 24), time(dep_hour, dep_min), _tz(airports["SIN"].utc_offset))
            arr_utc = dep_local.astimezone(UTC) + timedelta(minutes=route.duration_minutes)
            arr_dest = arr_utc.astimezone(_tz(airports[route.destination].utc_offset))
            ret_dep = _round_to_five_minutes(arr_dest + timedelta(minutes=120))
            ret_no = f"SX{int(flight_no[2:]) + 1}"
            out.append(
                Schedule(
                    flight_no=ret_no,
                    origin=route.destination,
                    destination="SIN",
                    departure_time=ret_dep.strftime("%H:%M"),
                    duration_minutes=route.duration_minutes,
                    aircraft=route.aircraft,
                    days_of_week=route.days_of_week,
                    terminal="1",
                    gate_prefix=_gate_prefix(ret_no),
                )
            )
    return out


def _route_region(destination: str) -> str:
    code_map = {a.code: a.region for a in AIRPORTS}
    return code_map[destination]


def _build_route_fares_and_deals(base_date: date) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    routes: dict[tuple[str, str], str] = {}
    deals: list[dict[str, Any]] = []
    for route in ROUTES_FROM_SIN:
        region = _route_region(route.destination)
        routes[("SIN", route.destination)] = region
        routes[(route.destination, "SIN")] = region
        deals.append(
            {
                "dealId": f"D-{route.destination}-ECO",
                "origin": "SIN",
                "destination": route.destination,
                "destinationCity": next(a.city for a in AIRPORTS if a.code == route.destination),
                "country": next(a.country for a in AIRPORTS if a.code == route.destination),
                "cabin": "economy",
                "fromPrice": float(REGION_PRICE[region]),
                "currency": "SGD",
                "validUntil": (base_date + timedelta(days=21)).isoformat(),
                "travelFrom": (base_date + timedelta(days=7)).isoformat(),
                "travelTo": (base_date + timedelta(days=97)).isoformat(),
                "theme": route.theme,
                "sortOrder": len(deals) + 1,
            }
        )

    route_fares: list[dict[str, Any]] = []
    for (origin, destination), region in sorted(routes.items()):
        base = REGION_PRICE[region]
        for (cabin, family), mult in REVENUE_MULTIPLIERS.items():
            route_fares.append(
                {
                    "origin": origin,
                    "destination": destination,
                    "cabin": cabin,
                    "fareFamily": family,
                    "basePrice": float(round_money(base * mult)),
                    "milesRequired": None,
                    "currency": "SGD",
                }
            )
        for (cabin, family), mult in AWARD_MULTIPLIERS.items():
            miles = int((Decimal(SAVER_MILES_BASE[region]) * mult / Decimal(100)).quantize(Decimal("1")) * 100)
            route_fares.append(
                {
                    "origin": origin,
                    "destination": destination,
                    "cabin": cabin,
                    "fareFamily": family,
                    "basePrice": float(round_money(base * Decimal("0.12"))),
                    "milesRequired": miles,
                    "currency": "SGD",
                }
            )
    return route_fares, deals[:8]


def _initial_members(password: str) -> list[dict[str, Any]]:
    return [
        {
            "memberId": "SM10000001",
            "title": "MS",
            "firstName": "Mei Ling",
            "lastName": "Tan",
            "email": "mei.tan@example.com",
            "password": password,
            "tier": "navigator",
            "milesBalance": 128450,
            "tierMiles": 62000,
            "memberSince": "2019-03-01",
        },
        {
            "memberId": "SM10000002",
            "title": "MR",
            "firstName": "Arjun",
            "lastName": "Raman",
            "email": "arjun.raman@example.com",
            "password": password,
            "tier": "meridian",
            "milesBalance": 412300,
            "tierMiles": 148500,
            "memberSince": "2012-07-15",
        },
        {
            "memberId": "SM10000003",
            "title": "MRS",
            "firstName": "Siti",
            "lastName": "Rahman",
            "email": "siti.rahman@example.com",
            "password": password,
            "tier": "voyager",
            "milesBalance": 46800,
            "tierMiles": 31200,
            "memberSince": "2021-11-20",
        },
        {
            "memberId": "SM10000004",
            "title": "MR",
            "firstName": "James",
            "lastName": "Wong",
            "email": "james.wong@example.com",
            "password": password,
            "tier": "explorer",
            "milesBalance": 8200,
            "tierMiles": 4100,
            "memberSince": "2025-05-02",
        },
        {
            "memberId": "SM10000005",
            "title": "DR",
            "firstName": "Olivia",
            "lastName": "Chen",
            "email": "olivia.chen@example.com",
            "password": password,
            "tier": "explorer",
            "milesBalance": 152000,
            "tierMiles": 12000,
            "memberSince": "2016-01-09",
        },
    ]


def _generated_members(password: str, rng: random.Random) -> list[dict[str, Any]]:
    members: list[dict[str, Any]] = []
    tiers = ["explorer", "explorer", "voyager", "navigator", "meridian"]
    for idx in range(6, 51):
        first = rng.choice(FIRST_NAMES)
        last = rng.choice(LAST_NAMES)
        tier = rng.choice(tiers)
        members.append(
            {
                "memberId": f"SM{10000000 + idx:08d}",
                "title": rng.choice(TITLES),
                "firstName": first,
                "lastName": last,
                "email": f"{first.lower().replace(' ', '.')}.{last.lower()}+{idx}@example.com",
                "password": password,
                "tier": tier,
                "milesBalance": rng.randint(2000, 250000),
                "tierMiles": rng.randint(0, 120000),
                "memberSince": (date(2014, 1, 1) + timedelta(days=rng.randint(0, 4300))).isoformat(),
            }
        )
    return members


def _booking_price(
    route_fare_index: dict[tuple[str, str, str, str], dict[str, Any]],
    flight_no: str,
    travel_date: date,
    origin: str,
    destination: str,
    cabin: str,
    fare_family: str,
) -> tuple[Decimal, int | None]:
    fare = route_fare_index[(origin, destination, cabin, fare_family)]
    base = Decimal(str(fare["basePrice"]))
    miles_required = fare["milesRequired"]
    if miles_required is None:
        quoted = revenue_quote(base, flight_no, travel_date, fare_family)
        return quoted.price, None
    return base, int(miles_required)


def _segment_time(schedule: Schedule, flight_date: date) -> tuple[str, str]:
    offsets = {a.code: a.utc_offset for a in AIRPORTS}
    hh, mm = map(int, schedule.departure_time.split(":"))
    dep = datetime.combine(flight_date, time(hh, mm), _tz(offsets[schedule.origin]))
    arr = dep.astimezone(UTC) + timedelta(minutes=schedule.duration_minutes)
    arr_local = arr.astimezone(_tz(offsets[schedule.destination]))
    return _as_local_iso(dep), _as_local_iso(arr_local)


def _miles_earned(duration: int, cabin: str, family: str) -> int:
    if family in ("saver", "advantage"):
        return 0
    factor = MILES_EARN_FACTOR[(cabin, family)]
    return int((Decimal(duration) * Decimal(8) * factor).quantize(Decimal("1")))


def _fixed_bookings(
    base_date: date,
    schedule_index: dict[str, Schedule],
    route_fare_index: dict[tuple[str, str, str, str], dict[str, Any]],
    members: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    member_emails = {member["memberId"]: member["email"] for member in members}
    specs = [
        {
            "pnr": "K7Q2XZ",
            "segments": [("S1", "SX318", base_date + timedelta(days=1), "SIN", "LHR", "economy", "value")],
            "passengers": [("P1", "adult", "MS", "Mei Ling", "Tan", "1990-04-12", "SM10000001")],
            "payment": ("card", "4242"),
            "channel": "web",
        },
        {
            "pnr": "M3P8RA",
            "segments": [
                ("S1", "SX24", base_date + timedelta(days=2), "SIN", "JFK", "business", "flexi"),
                ("S2", "SX25", base_date + timedelta(days=9), "JFK", "SIN", "business", "flexi"),
            ],
            "passengers": [("P1", "adult", "MR", "Arjun", "Raman", "1985-08-21", "SM10000002")],
            "payment": ("card", "1881"),
            "channel": "mobile",
        },
        {
            "pnr": "B9T4WK",
            "segments": [("S1", "SX221", base_date + timedelta(days=1), "SIN", "SYD", "premium_economy", "standard")],
            "passengers": [
                ("P1", "adult", "MRS", "Siti", "Rahman", "1988-06-02", "SM10000003"),
                ("P2", "child", "MSTR", "Adam", "Rahman", "2015-03-01", None),
            ],
            "payment": ("card", "5100"),
            "channel": "web",
        },
        {
            "pnr": "H5N2CJ",
            "segments": [("S1", "SX976", base_date + timedelta(days=3), "SIN", "BKK", "economy", "lite")],
            "passengers": [("P1", "adult", "MR", "James", "Wong", "1991-04-12", "SM10000004")],
            "payment": ("card", "7310"),
            "channel": "kiosk",
        },
        {
            "pnr": "Z8F6LD",
            "segments": [("S1", "SX638", base_date + timedelta(days=5), "SIN", "NRT", "business", "saver")],
            "passengers": [("P1", "adult", "DR", "Olivia", "Chen", "1987-10-19", "SM10000005")],
            "payment": ("miles", None),
            "channel": "web",
        },
        {
            "pnr": "G4V7YP",
            "segments": [("S1", "SX856", base_date + timedelta(days=1), "SIN", "HKG", "economy", "standard")],
            "passengers": [("P1", "adult", "MR", "Daniel", "Lim", "1993-11-30", None)],
            "payment": ("card", "0005"),
            "channel": "loadgen",
        },
    ]
    out: list[dict[str, Any]] = []
    for spec in specs:
        segment_payload: list[dict[str, Any]] = []
        segment_details: list[dict[str, str]] = []
        segment_total = Decimal("0")
        miles_used = 0
        miles_earned = 0

        for segment_id, flight_no, travel_date, origin, destination, cabin, family in spec["segments"]:
            sch = schedule_index[flight_no]
            unit, miles_required = _booking_price(route_fare_index, flight_no, travel_date, origin, destination, cabin, family)
            dep_local, arr_local = _segment_time(sch, travel_date)
            segment_payload.append(
                {
                    "segmentId": segment_id,
                    "flightNo": flight_no,
                    "date": travel_date.isoformat(),
                    "cabin": cabin,
                    "fareFamily": family,
                    "unitPrice": float(unit),
                    "milesRequired": miles_required,
                }
            )
            segment_details.append({"departure": dep_local, "arrival": arr_local})
            segment_total += unit
            miles_used += int(miles_required or 0)
            miles_earned += _miles_earned(sch.duration_minutes, cabin, family)

        passenger_payload: list[dict[str, Any]] = []
        for passenger_id, pax_type, title, first_name, last_name, date_of_birth, member_id in spec["passengers"]:
            passenger_payload.append(
                {
                    "passengerId": passenger_id,
                    "type": pax_type,
                    "title": title,
                    "firstName": first_name,
                    "lastName": last_name,
                    "dateOfBirth": date_of_birth,
                    "memberId": member_id,
                    "seat": "11A" if spec["pnr"] == "Z8F6LD" and passenger_id == "P1" else None,
                    "checkedIn": spec["pnr"] == "Z8F6LD" and passenger_id == "P1",
                }
            )

        lead_member_id = next((p["memberId"] for p in passenger_payload if p["memberId"]), None)
        lead_first_name = passenger_payload[0]["firstName"]
        lead_last_name = passenger_payload[0]["lastName"]
        lead_email = member_emails.get(lead_member_id, f"{lead_first_name.lower().replace(' ', '.')}.{lead_last_name.lower()}@example.com")
        payment_method, card_last4 = spec["payment"]
        passenger_count = len(passenger_payload)
        total_price = round_money(segment_total * Decimal(passenger_count))
        total_miles_used = miles_used * passenger_count

        booking = {
            "pnr": spec["pnr"],
            "status": "CONFIRMED",
            "channel": spec["channel"],
            "createdAt": datetime.combine(spec["segments"][0][2] - timedelta(days=5), time(3, 0), tzinfo=UTC)
            .isoformat(timespec="milliseconds")
            .replace("+00:00", "Z"),
            "segments": segment_payload,
            "passengers": passenger_payload,
            "contact": {"email": lead_email, "phone": "+65 8000 0001"},
            "payment": (
                {"method": "card", "cardLast4": card_last4}
                if payment_method == "card"
                else {"method": "miles", "memberId": lead_member_id, "milesAmount": total_miles_used}
            ),
            "totalPrice": float(total_price),
            "milesUsed": total_miles_used,
            "milesEarned": 0 if payment_method == "miles" else miles_earned * passenger_count,
            "_segmentDetails": segment_details,
        }
        out.append(booking)
    return out


def _random_pnr(rng: random.Random, used: set[str]) -> str:
    while True:
        pnr = "".join(rng.choice(PNR_ALPHABET) for _ in range(6))
        if pnr not in used:
            used.add(pnr)
            return pnr


def _generated_bookings(
    base_date: date,
    schedule_index: dict[str, Schedule],
    route_fare_index: dict[tuple[str, str, str, str], dict[str, Any]],
    rng: random.Random,
    fixed: list[dict[str, Any]],
    members: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    used = {b["pnr"] for b in fixed}
    schedules = [s for s in schedule_index.values() if s.origin == "SIN"]
    out: list[dict[str, Any]] = []
    for _ in range(124):
        sch = rng.choice(schedules)
        d = base_date + timedelta(days=rng.randint(-30, 30))
        cabin = rng.choice(CABINS)
        family = rng.choice(["lite", "value", "standard", "flexi"]) if cabin == "economy" else rng.choice(["standard", "flexi"])
        unit, _ = _booking_price(route_fare_index, sch.flight_no, d, sch.origin, sch.destination, cabin, family)
        passenger_count = 1 if rng.random() < 0.8 else 2
        members_or_guest = rng.random() < 0.75
        selected_member = rng.choice(members) if members_or_guest else None
        passengers = []
        for i in range(passenger_count):
            first = rng.choice(FIRST_NAMES)
            last = rng.choice(LAST_NAMES)
            if i == 0 and selected_member:
                first = selected_member["firstName"]
                last = selected_member["lastName"]
            passengers.append(
                {
                    "passengerId": f"P{i+1}",
                    "type": "adult" if i == 0 else "child",
                    "title": rng.choice(TITLES),
                    "firstName": first,
                    "lastName": last,
                    "dateOfBirth": "1990-01-01" if i == 0 else "2015-03-01",
                    "memberId": selected_member["memberId"] if i == 0 and selected_member else None,
                    "seat": None,
                    "checkedIn": False,
                }
            )
        pnr = _random_pnr(rng, used)
        booking = {
            "pnr": pnr,
            "status": "CONFIRMED",
            "channel": rng.choice(CHANNELS),
            "createdAt": datetime.combine(d - timedelta(days=rng.randint(2, 20)), time(rng.randint(0, 23), rng.choice([0, 15, 30, 45])), tzinfo=UTC)
            .isoformat(timespec="milliseconds")
            .replace("+00:00", "Z"),
            "segments": [
                {
                    "segmentId": "S1",
                    "flightNo": sch.flight_no,
                    "date": d.isoformat(),
                    "cabin": cabin,
                    "fareFamily": family,
                    "unitPrice": float(unit),
                    "milesRequired": None,
                }
            ],
            "passengers": passengers,
            "contact": {"email": f"{passengers[0]['firstName'].lower().replace(' ', '.')}@example.com", "phone": f"+65 8{rng.randint(100,999)} {rng.randint(1000,9999)}"},
            "payment": {"method": "card", "cardLast4": f"{rng.randint(0, 9999):04d}"},
            "totalPrice": float(round_money(unit * Decimal(passenger_count))),
            "milesUsed": 0,
            "milesEarned": _miles_earned(sch.duration_minutes, cabin, family) * passenger_count,
        }
        out.append(booking)
    return out


def _loyalty_activity(
    base_date: date,
    members: list[dict[str, Any]],
    bookings: list[dict[str, Any]],
    schedule_index: dict[str, Schedule],
    rng: random.Random,
) -> list[dict[str, Any]]:
    member_booking_map: dict[str, list[dict[str, Any]]] = {}
    for booking in bookings:
        for passenger in booking["passengers"]:
            member_id = passenger.get("memberId")
            if member_id:
                member_booking_map.setdefault(member_id, []).append(booking)

    activity_descriptions = {
        "ADJUSTMENT": "Tier bonus adjustment",
        "EXPIRY": "Miles expiry adjustment",
    }

    items: list[dict[str, Any]] = []
    i = 1
    base_dt = datetime.combine(base_date, time(12, 0), tzinfo=UTC)
    for member in members:
        member_bookings = member_booking_map.get(member["memberId"], [])
        events = rng.randint(6, 12)
        for _ in range(events):
            pax_type = rng.choice(["ACCRUAL", "REDEMPTION", "ADJUSTMENT", "EXPIRY"])
            linked = rng.choice(member_bookings) if member_bookings else None
            seg = linked["segments"][0] if linked else None
            miles = rng.randint(400, 9000)
            if pax_type in ("REDEMPTION", "EXPIRY"):
                miles = -miles

            if seg:
                schedule = schedule_index.get(seg["flightNo"])
                route = f"{schedule.origin}-{schedule.destination}" if schedule else "SIN-UNK"
                description = f"Flight {seg['flightNo']} {route} {seg['cabin'].replace('_', ' ').title()}"
            else:
                description = activity_descriptions.get(pax_type, "General miles update")

            items.append(
                {
                    "activityId": _new_id("A", i),
                    "memberId": member["memberId"],
                    "date": (base_dt - timedelta(days=rng.randint(1, 180), minutes=rng.randint(0, 1440)))
                    .isoformat(timespec="milliseconds")
                    .replace("+00:00", "Z"),
                    "type": pax_type,
                    "description": description,
                    "miles": miles,
                    "pnr": linked["pnr"] if linked and rng.random() < 0.6 else None,
                }
            )
            i += 1
    return items


def _kiosk_sessions(base_date: date, bookings: list[dict[str, Any]], rng: random.Random) -> list[dict[str, Any]]:
    statuses = ["BOARDING_PASS_ISSUED"] * 60 + ["CHECKED_IN"] * 20 + ["STARTED"] * 10 + ["ABANDONED"] * 10
    sessions: list[dict[str, Any]] = []
    for i in range(200):
        booking = rng.choice(bookings)
        started = datetime.combine(base_date - timedelta(days=rng.randint(0, 6)), time(rng.randint(0, 23), rng.randint(0, 59)), tzinfo=UTC)
        session_id = f"cs_{rng.getrandbits(80):020x}"
        status = rng.choice(statuses)
        passengers = [p["passengerId"] for p in booking["passengers"]]
        sessions.append(
            {
                "sessionId": session_id,
                "pnr": booking["pnr"],
                "channel": "kiosk",
                "kioskId": f"SIN-T{rng.choice([2,3])}-K{rng.randint(1,24):02d}",
                "airport": "SIN",
                "status": status,
                "passengerIds": passengers,
                "passengerCount": len(passengers),
                "startedAt": started.isoformat(timespec="seconds").replace("+00:00", "Z"),
                "updatedAt": (started + timedelta(minutes=rng.randint(1, 90))).isoformat(timespec="seconds").replace("+00:00", "Z"),
                "traceId": f"{rng.getrandbits(128):032x}",
                "expiresAt": int((started + timedelta(days=30)).timestamp()),
            }
        )
    return sessions


def generate_data(base_date: date, demo_member_password: str) -> dict[str, Any]:
    rng = random.Random(20261224)
    airports = [
        {
            "code": a.code,
            "name": a.name,
            "city": a.city,
            "country": a.country,
            "region": a.region,
            "utcOffset": a.utc_offset,
            "isHub": a.is_hub,
        }
        for a in AIRPORTS
    ]
    schedules = _build_schedules()
    schedule_index = {s.flight_no: s for s in schedules}
    route_fares, deals = _build_route_fares_and_deals(base_date)
    route_fare_index = {(f["origin"], f["destination"], f["cabin"], f["fareFamily"]): f for f in route_fares}

    members = _initial_members(demo_member_password) + _generated_members(demo_member_password, rng)
    fixed_bookings = _fixed_bookings(base_date, schedule_index, route_fare_index, members)
    generated_bookings = _generated_bookings(base_date, schedule_index, route_fare_index, rng, fixed_bookings, members)
    bookings = fixed_bookings + generated_bookings
    activity = _loyalty_activity(base_date, members, bookings, schedule_index, rng)
    sessions = _kiosk_sessions(base_date, bookings, rng)

    booking_payload_bookings = []
    for booking in bookings:
        booking_payload_bookings.append(
            {
                "pnr": booking["pnr"],
                "status": booking["status"],
                "channel": booking["channel"],
                "createdAt": booking["createdAt"],
                "segments": booking["segments"],
                "passengers": booking["passengers"],
                "contact": booking["contact"],
                "payment": booking["payment"],
                "totalPrice": booking["totalPrice"],
                "milesUsed": booking["milesUsed"],
                "milesEarned": booking["milesEarned"],
            }
        )

    return {
        "bookingSeed": {
            "airports": airports,
            "schedules": [
                {
                    "flightNo": s.flight_no,
                    "origin": s.origin,
                    "destination": s.destination,
                    "departureTime": s.departure_time,
                    "durationMinutes": s.duration_minutes,
                    "aircraft": s.aircraft,
                    "daysOfWeek": s.days_of_week,
                    "terminal": s.terminal,
                    "gatePrefix": s.gate_prefix,
                }
                for s in schedules
            ],
            "bookings": booking_payload_bookings,
        },
        "faresSeed": {"routeFares": route_fares, "deals": deals},
        "loyaltySeed": {"members": members, "activity": activity},
        "kioskSessions": sessions,
    }

