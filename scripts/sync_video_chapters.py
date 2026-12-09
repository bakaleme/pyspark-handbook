#!/usr/bin/env python3
"""Sync video chapters into lesson frontmatter.

Each fframes video defines its captions with timestamps. Those become the
chapter markers shown under the lesson video player, so chapters can never
drift from the actual narration.

Usage: python3 scripts/sync_video_chapters.py
"""
from __future__ import annotations

import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent

# lesson path -> video slug
LESSON_VIDEOS = {
    "02-data-engineering-basics/06-apache-spark-introduction.md": "spark-architecture",
    "03-spark-architecture/01-driver-and-executors.md": "driver-executors",
    "03-spark-architecture/06-dag-execution.md": "dag-execution",
    "03-spark-architecture/07-lazy-evaluation.md": "lazy-evaluation",
    "03-spark-architecture/05-partitions.md": "partitions",
    "03-spark-architecture/10-shuffle.md": "shuffle",
    "06-joins-and-aggregations/03-inner-left-right-full-joins.md": "joins",
    "07-window-functions/01-window-partitionby.md": "window-functions",
    "08-reading-and-writing-data/01-csv-json-parquet-orc.md": "row-vs-columnar-delta",
    "08-reading-and-writing-data/09-managed-vs-external-tables.md": "managed-vs-external",
    "09-performance-optimization/03-broadcast-joins.md": "broadcast-join",
    "09-performance-optimization/01-repartition-vs-coalesce.md": "repartition-coalesce",
    "09-performance-optimization/08-aqe.md": "aqe",
    "09-performance-optimization/07-data-skew.md": "data-skew",
    "10-advanced-pyspark/06-watermarks.md": "watermarks-late-data",
    "10-advanced-pyspark/07-spark-connect-and-declarative-pipelines.md": "spark-connect-serverless",
    "11-production-data-engineering/01-building-etl-pipelines.md": "etl-pipeline",
    "11-production-data-engineering/02-incremental-loads.md": "incremental-processing",
    "11-production-data-engineering/04-scd-type-1-type-2.md": "scd-type1-type2",
}


def chapters_for(slug: str) -> list[tuple[float, str]]:
    source = ROOT / "videos" / slug / "src" / "lib.rs"
    if not source.exists():
        return []
    text = source.read_text()
    # Scope extraction strictly to the caption table so non-caption tuples
    # (such as axis tick labels) can never be mistaken for chapter markers.
    block = re.search(r"(?:fn caption_at\b|const CAPTIONS\b)[\s\S]*?\]\s*;", text)
    target = block.group(0) if block else text
    found = re.findall(r'\(\s*(\d+(?:\.\d+)?)\s*,\s*"([^"]+)"', target)
    chapters = []
    for seconds, caption in found:
        label = caption.rstrip(".").split(": ")[0]
        if len(label) > 46:
            label = label[:44].rstrip() + "…"
        chapters.append((float(seconds), label))
    return chapters


def main() -> None:
    updated = []
    for lesson, slug in LESSON_VIDEOS.items():
        path = ROOT / "content" / "lessons" / lesson
        if not path.exists():
            continue
        if not (ROOT / "videos" / "rendered" / f"{slug}.mp4").exists():
            continue
        chapters = chapters_for(slug)
        if not chapters:
            continue

        text = path.read_text()
        frontmatter = text.split("---")[1]

        # Ensure video fields exist.
        lines = text.split("\n")
        if "\nvideo:" not in frontmatter:
            index = next(i for i, line in enumerate(lines) if line.startswith("tags:"))
            caption = chapters[0][1]
            lines[index + 1 : index + 1] = [f"video: {slug}", f'videoCaption: "{caption}"']
            text = "\n".join(lines)

        # Replace or append the chapters block inside frontmatter.
        block = "chapters:\n" + "\n".join(
            f'  - {{ time: {int(seconds)}, label: "{label}" }}' for seconds, label in chapters
        )
        if re.search(r"^chapters:\n(  - .*\n?)+", text, re.M):
            text = re.sub(r"^chapters:\n(  - .*\n?)+", block + "\n", text, count=1, flags=re.M)
        else:
            end = text.index("\n---", 3)
            text = text[:end] + "\n" + block + text[end:]

        path.write_text(text)
        updated.append(f"{slug} -> {lesson} ({len(chapters)} chapters)")

    print("\n".join(updated) or "nothing to update")


if __name__ == "__main__":
    main()
