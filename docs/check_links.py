#!/usr/bin/env python3
from __future__ import annotations

import re
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MD_FILES = [ROOT / "README.md", *ROOT.glob("docs/**/*.md")]
LINK_RE = re.compile(r"\[[^\]]+\]\(([^)]+)\)")


def should_skip(target: str) -> bool:
    return (
        target.startswith("http://")
        or target.startswith("https://")
        or target.startswith("mailto:")
        or target.startswith("#")
        or target.strip() == ""
    )


def check_file(md: Path) -> list[str]:
    errors: list[str] = []
    text = md.read_text(encoding="utf-8")
    for raw in LINK_RE.findall(text):
        target = raw.strip().split()[0]
        if should_skip(target):
            continue
        path_part = target.split("#", 1)[0]
        resolved = (md.parent / path_part).resolve()
        if not resolved.exists():
            errors.append(f"{md.relative_to(ROOT)} -> {target} (missing)")
    return errors


def main() -> int:
    missing: list[str] = []
    for md in MD_FILES:
        if md.exists():
            missing.extend(check_file(md))
    if missing:
        print("Broken markdown links:")
        for item in missing:
            print(f"- {item}")
        return 1
    print(f"OK: checked {len([f for f in MD_FILES if f.exists()])} markdown files")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

