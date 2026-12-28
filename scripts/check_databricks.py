#!/usr/bin/env python3
"""Validate the short Databricks interview guide in content/databricks/.

Checks:
- every question Q1..Q100 appears exactly once as a `## Qn.` heading
- no coach-speak labels or filler phrases are left
- the guide stays compact (word budget per module and in total)

Usage: python3 scripts/check_databricks.py [path ...]
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
FLUFF = [
    r"teach it\.",
    r"\btrap\.",
    r"senior framing",
    r"interview phrasing",
    r"say it like this",
    r"big idea",
    r"follow-up you should expect",
    r"bonus point",
    r"why this matters for troubleshooting",
    r"watch out for\b",
]
# Word budgets for the trimmed guide (code blocks included).
TOTAL_BUDGET = 9800
PER_FILE_BUDGET = {
    "01-foundations.md": 1150,
    "02-spark-execution.md": 800,
    "03-joins-skew-aqe.md": 900,
    "04-delta-lake.md": 1400,
    "05-layout-medallion.md": 1000,
    "06-ingestion-streaming.md": 950,
    "07-lakeflow-cdc.md": 950,
    "08-governance-jobs-cicd.md": 850,
    "09-coding-round.md": 600,
    "10-scenarios-rapid-fire.md": 1100,
    "flashcards.md": 1155,
}


def main() -> int:
    args = sys.argv[1:]
    if args:
        paths = []
        for arg in args:
            target = pathlib.Path(arg)
            if not target.is_absolute():
                target = ROOT / target
            paths.extend([target] if target.is_file() else sorted(target.glob("*.md")))
    else:
        paths = sorted((ROOT / "content" / "databricks").glob("*.md"))

    errors: list[str] = []
    seen: dict[int, str] = {}
    total = 0
    for path in paths:
        text = path.read_text()
        name = path.name
        if not text.startswith("# "):
            errors.append(f"{name}: must start with an H1 heading")
        words = len(text.split())
        total += words
        budget = PER_FILE_BUDGET.get(name)
        if budget and words > budget:
            errors.append(f"{name}: {words} words (budget {budget})")
        for pattern in FLUFF:
            if re.search(pattern, text, flags=re.I):
                errors.append(f"{name}: filler phrase {pattern!r} still present")
        if name == "flashcards.md":
            continue
        found = re.findall(r"^## Q(\d+)\.", text, flags=re.M)
        for number in found:
            n = int(number)
            if n in seen:
                errors.append(f"{name}: Q{n} also appears in {seen[n]}")
            seen[n] = name
        # Questions must be numbered in ascending order within a file.
        numbers = [int(n) for n in found]
        if numbers != sorted(numbers):
            errors.append(f"{name}: question numbers are not in ascending order")

    # Only enforce the full 1..100 coverage when the whole guide is checked.
    full = all((ROOT / "content" / "databricks" / f"{name}").exists() for name in PER_FILE_BUDGET)
    if full and not args:
        missing = sorted(set(range(1, 101)) - set(seen))
        if missing:
            errors.append(f"missing questions: {missing}")
        if total > TOTAL_BUDGET:
            errors.append(f"guide is {total} words (total budget {TOTAL_BUDGET})")

    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s)")
        return 1
    print(f"OK: {len(paths)} file(s), {len(seen)} questions, {total} words")
    return 0


if __name__ == "__main__":
    sys.exit(main())
