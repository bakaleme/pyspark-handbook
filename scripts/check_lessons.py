#!/usr/bin/env python3
"""Validate lesson files against the short teacher-style format.

Usage:
    python3 scripts/check_lessons.py                 # check every lesson
    python3 scripts/check_lessons.py content/lessons/04-pyspark-fundamentals
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SECTIONS = [
    "What is it?",
    "Example",
    "How it works",
    "Code",
    "Common mistakes",
    "Practice",
    "Summary",
]
DIAGRAMS = {
    "spark-architecture",
    "lazy-evaluation",
    "partitions",
    "shuffle",
    "narrow-wide",
    "etl-pipeline",
    "broadcast-join",
    "repartition-coalesce",
}
MAX_PROSE_WORDS = 500
PLACEHOLDER = re.compile(r"\bTODO\b|coming soon|lorem ipsum|placeholder text|placeholder lesson|\[placeholder\]", re.I)


def split_sections(body: str) -> list[tuple[str, str]]:
    parts = re.split(r"^## (.+)$", body, flags=re.M)
    return [(parts[i].strip(), parts[i + 1]) for i in range(1, len(parts), 2)]


def check_file(path: pathlib.Path) -> list[str]:
    errors: list[str] = []
    text = path.read_text()
    rel = path.relative_to(ROOT) if path.is_relative_to(ROOT) else path

    m = re.match(r"^---\n(.*?)\n---\n(.*)$", text, flags=re.S)
    if not m:
        return [f"{rel}: missing frontmatter"]
    front, body = m.group(1), m.group(2)
    for key in ("title", "summary", "minutes", "level", "tags"):
        if not re.search(rf"^{key}:", front, flags=re.M):
            errors.append(f"{rel}: frontmatter missing {key}")

    sections = split_sections(body)
    headings = [h for h, _ in sections]
    if headings != SECTIONS:
        errors.append(f"{rel}: headings are {headings}, expected {SECTIONS}")
    content = dict(sections)

    code = content.get("Code", "")
    if "```python" not in code:
        errors.append(f"{rel}: Code section needs a ```python block")
    if "| Line" not in code:
        errors.append(f"{rel}: Code section needs a `| Line | What it does |` table")

    practice = content.get("Practice", "")
    quizzes = re.findall(r"```quiz\n(.*?)```", practice, flags=re.S)
    exercises = re.findall(r"```exercise\n(.*?)```", practice, flags=re.S)
    if len(quizzes) != 1:
        errors.append(f"{rel}: Practice needs exactly one quiz block (found {len(quizzes)})")
    if len(exercises) != 1:
        errors.append(f"{rel}: Practice needs exactly one exercise block (found {len(exercises)})")
    for kind, blocks in (("quiz", quizzes), ("exercise", exercises)):
        for raw in blocks:
            try:
                data = json.loads(raw)
            except json.JSONDecodeError as error:
                errors.append(f"{rel}: invalid {kind} JSON: {error}")
                continue
            if kind == "quiz":
                if not data.get("question") or not data.get("explanation"):
                    errors.append(f"{rel}: quiz needs question and explanation")
                options = data.get("options") or []
                if len(options) < 2:
                    errors.append(f"{rel}: quiz needs at least two options")
                if not isinstance(data.get("answer"), int) or not 0 <= data["answer"] < len(options):
                    errors.append(f"{rel}: quiz answer index out of range")
            else:
                if not data.get("title") or not data.get("solution"):
                    errors.append(f"{rel}: exercise needs title and solution")

    # Diagrams must use an implemented name.
    for raw in re.findall(r"```diagram\n(.*?)```", body, flags=re.S):
        try:
            name = json.loads(raw).get("name", "")
        except json.JSONDecodeError:
            name = raw.strip()
        if name not in DIAGRAMS:
            errors.append(f"{rel}: unknown diagram {name!r}")

    if PLACEHOLDER.search(body):
        errors.append(f"{rel}: contains placeholder text")

    # Prose length: strip fenced blocks and tables, count words.
    prose = re.sub(r"```.*?```", " ", body, flags=re.S)
    prose = "\n".join(line for line in prose.splitlines() if not line.lstrip().startswith("|"))
    words = len(prose.split())
    if words > MAX_PROSE_WORDS:
        errors.append(f"{rel}: {words} prose words (max {MAX_PROSE_WORDS})")
    return errors


def main() -> int:
    args = sys.argv[1:]
    if args:
        paths: list[pathlib.Path] = []
        for arg in args:
            target = pathlib.Path(arg)
            if not target.is_absolute():
                target = ROOT / target
            paths.extend([target] if target.is_file() else sorted(target.glob("*.md")))
    else:
        paths = sorted((ROOT / "content" / "lessons").glob("*/*.md"))
    errors: list[str] = []
    for path in paths:
        errors.extend(check_file(path))
    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s) in {len(paths)} file(s)")
        return 1
    print(f"OK: {len(paths)} lesson file(s) follow the short format")
    return 0


if __name__ == "__main__":
    sys.exit(main())
