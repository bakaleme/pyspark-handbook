---
title: "Project 4: Incremental Data Pipeline"
summary: Process only new events with a high-water mark, dedupe, and stay idempotent.
minutes: 40
level: Project
tags: [project, incremental, watermark, parquet]
---

## What is it?

A batch pipeline that processes only unseen events. It keeps a **high-water mark** (the maximum processed `event_time`) in a JSON state file and reads only newer events, deduplicating by `event_id` (newest wins), upserting into curated Parquet and staying unchanged when there is no new data. It assumes the source assigns increasing `event_time`; late events need a different design.

## Example

A clickstream collector writes one JSON file per hour and a nightly job adds the day's events to a curated table. With a watermark it reads only new files, deduplicates retried events and appends nothing twice.

## How it works

1. Read the watermark from the state file, or start fresh.
2. Filter raw events to `event_time > watermark` and stop early if nothing is new.
3. Deduplicate new rows by id, union with the existing table and deduplicate again.
4. Overwrite the curated table, then save the new maximum time.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">raw JSON</span><span class="flow-arrow">→ filter &gt; watermark →</span><span class="flow-box">new events</span></div>
  <div class="flow-row"><span class="flow-box">curated Parquet</span><span class="flow-arrow">→ union + dedupe →</span><span class="flow-box">curated Parquet</span></div>
  <div class="flow-row"><span class="flow-box">state.json</span><span class="flow-arrow">← max(event_time) ←</span><span class="flow-box flow-box-accent">new batch</span></div>
  <figcaption>The watermark is the contract between runs: everything at or below it is already processed.</figcaption>
</figure>

## Code

```python
import json
import os
import tempfile

from pyspark.sql import Window
from pyspark.sql import functions as F
from pyspark.sql import types as T

EVENT_SCHEMA = T.StructType([
    T.StructField("event_id", T.IntegerType()),
    T.StructField("user_id", T.StringType()),
    T.StructField("event_time", T.TimestampType()),
    T.StructField("event_type", T.StringType()),
])


def read_watermark(path):
    if not os.path.exists(path):
        return None
    with open(path) as handle:
        return json.load(handle)["last_event_time"]


def write_watermark(path, value):
    with open(path, "w") as handle:
        json.dump({"last_event_time": value}, handle)


def run_incremental(spark, raw_dir, curated_path, state_path):
    watermark = read_watermark(state_path)

    raw = spark.read.schema(EVENT_SCHEMA).json(raw_dir)
    if watermark is not None:
        raw = raw.filter(F.col("event_time") > F.lit(watermark).cast("timestamp"))

    if raw.rdd.isEmpty():
        print("no new events")
        return spark.read.parquet(curated_path) if os.path.exists(curated_path) else None

    w = Window.partitionBy("event_id").orderBy(F.col("event_time").desc())
    new_rows = raw.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

    if os.path.exists(curated_path):
        combined = spark.read.parquet(curated_path).unionByName(new_rows)
    else:
        combined = new_rows

    curated = combined.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
    curated.write.mode("overwrite").parquet(curated_path)

    max_time = new_rows.agg(F.max("event_time")).first()[0]
    write_watermark(state_path, max_time.isoformat(sep=" "))
    return spark.read.parquet(curated_path)


with tempfile.TemporaryDirectory() as tmp:
    raw_dir = os.path.join(tmp, "raw")
    curated_path = os.path.join(tmp, "curated")
    state_path = os.path.join(tmp, "state.json")
    os.makedirs(raw_dir)

    with open(os.path.join(raw_dir, "batch_1.json"), "w") as handle:
        handle.write(
            '{"event_id": 1, "user_id": "U-1", "event_time": "2024-01-01 10:00:00", "event_type": "login"}\n'
            '{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:05:00", "event_type": "view"}\n'
        )
    first = run_incremental(spark, raw_dir, curated_path, state_path)
    print("run 1 rows:", first.count(), "watermark:", read_watermark(state_path))

    with open(os.path.join(raw_dir, "batch_2.json"), "w") as handle:
        handle.write(
            '{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:07:00", "event_type": "purchase"}\n'
            '{"event_id": 3, "user_id": "U-1", "event_time": "2024-01-01 10:10:00", "event_type": "logout"}\n'
            '{"event_id": 4, "user_id": "U-3", "event_time": "2024-01-01 10:15:00", "event_type": "login"}\n'
        )
    second = run_incremental(spark, raw_dir, curated_path, state_path)
    print("run 2 rows:", second.count(), "watermark:", read_watermark(state_path))

    third = run_incremental(spark, raw_dir, curated_path, state_path)
    print("run 3 rows:", third.count(), "watermark:", read_watermark(state_path))

    second.orderBy("event_id").show()
```

| Line | What it does |
| --- | --- |
| 1-3, 5-7 | Imports state, file, window, function and type helpers. |
| 9-14 | Declares the event schema once. |
| 17-21 | Reads the watermark; a missing file means "first run". |
| 24-26 | Writes the watermark as JSON. |
| 29-30 | Main entry point with paths as arguments, loading the last processed time. |
| 32-34 | Reads every batch file and keeps only events after the watermark when one exists. |
| 36-38 | Stops early when there is nothing new, returning the current table. |
| 40-41 | Keeps the newest row per event id. |
| 43-46 | Unions the new rows with the existing curated table. |
| 48-49 | Deduplicates again so an updated event replaces its old version, then overwrites the curated table. |
| 51-53 | Saves the new maximum time and returns a fresh read. |
| 56-60 | Creates temporary paths for raw, curated and state and makes the raw directory. |
| 62-68 | Writes the first batch, runs the pipeline and reports the watermark. |
| 70-77 | Writes the second batch including an updated event 2, runs again and reports. |
| 79-80 | Runs with no new data and reports that nothing changed. |
| 82 | Shows the final curated rows. |

Expected output:

```output
run 1 rows: 2 watermark: 2024-01-01 10:05:00
run 2 rows: 4 watermark: 2024-01-01 10:15:00
no new events
run 3 rows: 4 watermark: 2024-01-01 10:15:00
+--------+-------+-------------------+----------+
|event_id|user_id|         event_time|event_type|
+--------+-------+-------------------+----------+
|       1|    U-1|2024-01-01 10:00:00|     login|
|       2|    U-2|2024-01-01 10:07:00|  purchase|
|       3|    U-1|2024-01-01 10:10:00|    logout|
|       4|    U-3|2024-01-01 10:15:00|     login|
+--------+-------+-------------------+----------+
```

## Common mistakes

- Using `>=` without deduplication, so the boundary event is processed twice.
- Using `>` and ignoring late events, which skips anything older than the watermark forever.
- Writing the watermark before the data, so a crash between the two loses events.
- Returning the lazy DataFrame before overwrite; return a fresh read instead.

## Practice

```quiz
{
  "question": "What is the main purpose of storing a watermark (the highest processed timestamp) for an incremental pipeline?",
  "options": ["To compress the output", "To read only rows newer than the last successful run", "To shuffle less data", "To infer the schema"],
  "answer": 1,
  "explanation": "The watermark is the filter boundary for the next run, so each run processes only new or changed rows."
}
```

```exercise
{
  "title": "Make the incremental append idempotent",
  "prompt": "The same input batch may be delivered twice. Show how to avoid duplicate rows in the target table using dropDuplicates on the business key.",
  "starter": "deduped = new_rows.dropDuplicates(['order_id'])",
  "solution": "deduped = (new_rows\n    .withColumn('rn', F.row_number().over(Window.partitionBy('order_id').orderBy(F.col('updated_at').desc())))\n    .filter('rn = 1')\n    .drop('rn'))",
  "explanation": "Keeping the latest row per business key means a repeated batch lands the same final rows instead of duplicates."
}
```

Tests for the pipeline (assuming `run_incremental` and `read_watermark` live in `incremental.py`):

```python
import pytest
from pyspark.sql import SparkSession

from incremental import read_watermark, run_incremental


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-incremental")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def write_batch(raw_dir, name, lines):
    (raw_dir / name).write_text("\n".join(lines) + "\n")


def test_incremental_is_idempotent(spark, tmp_path):
    raw = tmp_path / "raw"
    raw.mkdir()
    curated = tmp_path / "curated"
    state = tmp_path / "state.json"

    write_batch(raw, "b1.json", [
        '{"event_id": 1, "user_id": "U-1", "event_time": "2024-01-01 10:00:00", "event_type": "login"}',
        '{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:05:00", "event_type": "view"}',
    ])
    first = run_incremental(spark, str(raw), str(curated), str(state))
    assert first.count() == 2
    assert read_watermark(str(state)) == "2024-01-01 10:05:00"

    write_batch(raw, "b2.json", [
        '{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:07:00", "event_type": "purchase"}',
        '{"event_id": 3, "user_id": "U-1", "event_time": "2024-01-01 10:10:00", "event_type": "logout"}',
    ])
    second = run_incremental(spark, str(raw), str(curated), str(state))
    assert second.count() == 3
    assert second.filter("event_id = 2").first()["event_type"] == "purchase"
    assert read_watermark(str(state)) == "2024-01-01 10:10:00"

    third = run_incremental(spark, str(raw), str(curated), str(state))
    assert third.count() == 3
    assert read_watermark(str(state)) == "2024-01-01 10:10:00"
```

Run with `pytest -q`. Add a test with a late event and decide how the pipeline should behave.

## Summary

Incremental processing is a watermark, deduplication and a safe write order. It reads only the delta and stays correct on retries, but it is blind to late events, so document that assumption or extend the design.

See also [Incremental load with a high-water mark](../../cookbook.html#k-002) — to load incrementally with a high-water mark.
