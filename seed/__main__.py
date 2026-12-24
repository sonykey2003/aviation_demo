from __future__ import annotations

import argparse
import json
import os
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from .aws_init import ensure_aws_resources
from .generator import generate_data
from .loader import run_loader


def _base_date() -> date:
    value = os.getenv("SEED_BASE_DATE", "").strip()
    if value:
        return date.fromisoformat(value)
    return datetime.now(ZoneInfo("Asia/Singapore")).date()


def _write_generated(out_dir: Path, data: dict) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    for key, filename in (
        ("bookingSeed", "booking-seed.json"),
        ("faresSeed", "fares-seed.json"),
        ("loyaltySeed", "loyalty-seed.json"),
        ("kioskSessions", "kiosk-sessions.json"),
    ):
        (out_dir / filename).write_text(json.dumps(data[key], indent=2), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m seed")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("init-aws")
    gen = sub.add_parser("generate")
    gen.add_argument("--out", required=True, help="Output directory")
    sub.add_parser("run")
    args = parser.parse_args()

    seed_data = generate_data(_base_date(), os.getenv("DEMO_MEMBER_PASSWORD", "Straits2026!"))

    if args.command == "init-aws":
        print(json.dumps(ensure_aws_resources(), indent=2))
        return
    if args.command == "generate":
        _write_generated(Path(args.out), seed_data)
        print(f"Generated seed data at {args.out}")
        return

    if os.getenv("AWS_ENDPOINT_URL") or os.getenv("AWS_ACCESS_KEY_ID") or os.getenv("AWS_SECRET_ACCESS_KEY"):
        ensure_aws_resources()
    result = run_loader(seed_data)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

