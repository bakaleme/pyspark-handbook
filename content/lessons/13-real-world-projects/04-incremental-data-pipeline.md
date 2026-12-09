---
title: "Project 4: Incremental Data Pipeline"
summary: Process only new events with a high-water mark, dedupe, and stay idempotent.
minutes: 40
level: Project
tags: [project, incremental, watermark, parquet]
---

## What is it?

A batch pipeline that processes only the events it has not seen before.

**Requirements**

- Raw JSON event batches arrive in a directory over time.
- Keep a **high-water mark** (the maximum processed `event_time`) in a JSON state file.
- On each run, read only events newer than the watermark.
- Deduplicate by `event_id`, keeping the newest version.
- Upsert into a curated Parquet table.
- Be idempotent: with no new data, the curated table does not change.
- Assumption: the source assigns increasing `event_time` values. Late events need a
  different design (see the common mistakes).

## Why do we need it?

Full reloads are simple but expensive. If a table grows by 2 GB a day, reprocessing a year
of history every night is wasteful. Incremental processing reads only the delta, which is
faster, cheaper and kinder to the cluster. The price is state: you must know what you have
already processed, and you must handle duplicates and reruns safely.

## A simple real-world example

A clickstream collector writes one JSON file per hour. A nightly job should add the day's
events to a curated table. Without a watermark, the job reprocesses everything. With one, it
reads four new files, deduplicates retried events and appends nothing twice.

## How it works

1. Read the watermark from the state file (or start fresh).
2. Read all raw events and filter `event_time > watermark`.
3. If nothing is new, stop.
4. Deduplicate the new rows by id.
5. Union with the existing curated table and deduplicate again.
6. Overwrite the curated table.
7. Save the new maximum time as the watermark.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">raw JSON</span><span class="flow-arrow">→ filter &gt; watermark →</span><span class="flow-box">new events</span></div>
  <div class="flow-row"><span class="flow-box">curated Parquet</span><span class="flow-arrow">→ union + dedupe →</span><span class="flow-box">curated Parquet</span></div>
  <div class="flow-row"><span class="flow-box">state.json</span><span class="flow-arrow">← max(event_time) ←</span><span class="flow-box flow-box-accent">new batch</span></div>
  <figcaption>The watermark is the contract between runs: everything at or below it is already processed.</figcaption>
</figure>

## PySpark syntax

```python
spark.read.schema(schema).json(raw_dir)
df.filter(F.col("event_time") > F.lit(watermark).cast("timestamp"))
df.withColumn("rn", F.row_number().over(w)).filter("rn = 1")
existing.unionByName(new_rows)
df.write.mode("overwrite").parquet(curated_path)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–7 | Imports state, file, window, function and type helpers. |
| 9–14 | Declares the event schema once. |
| 17–21 | Reads the watermark; a missing file means "first run". |
| 24–26 | Writes the watermark as JSON. |
| 29 | Main entry point with paths as arguments. |
| 30 | Loads the last processed time. |
| 32 | Reads every batch file in the directory. |
| 33–34 | Keeps only events after the watermark when one exists. |
| 36–38 | Stops early when there is nothing new, returning the current table. |
| 40–41 | Keeps the newest row per event id. |
| 43–46 | Unions the new rows with the existing curated table. |
| 48 | Deduplicates again, so an updated event replaces its old version. |
| 49 | Overwrites the curated table atomically at the directory level. |
| 51–52 | Saves the new maximum time. |
| 53 | Returns a fresh read, not the lazy plan that points at old files. |
| 56–60 | Creates temporary paths for raw, curated and state. |
| 62–66 | Writes the first batch. |
| 67–68 | Runs and reports the first watermark. |
| 70–75 | Writes the second batch, including an updated event 2. |
| 76–77 | Runs again: 4 rows, event 2 updated. |
| 79–80 | Runs with no new data: still 4 rows. |
| 82 | Shows the final curated rows. |

## Sample input

```text
raw/batch_1.json
{"event_id": 1, "user_id": "U-1", "event_time": "2024-01-01 10:00:00", "event_type": "login"}
{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:05:00", "event_type": "view"}

raw/batch_2.json
{"event_id": 2, "user_id": "U-2", "event_time": "2024-01-01 10:07:00", "event_type": "purchase"}
{"event_id": 3, "user_id": "U-1", "event_time": "2024-01-01 10:10:00", "event_type": "logout"}
{"event_id": 4, "user_id": "U-3", "event_time": "2024-01-01 10:15:00", "event_type": "login"}
```

## Expected output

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

- **Using `>=` without deduplication.** The boundary event is processed twice.
- **Using `>` and ignoring late events.** An event that arrives after the watermark with an
  older timestamp is skipped forever. Fix it by processing by ingestion time, or by keeping
  a longer look-back window and deduplicating.
- **Writing the watermark before the data.** A crash between the two loses events. Write data
  first, then state.
- **No dedupe.** Retried or updated events create duplicates.
- **Assuming the returned DataFrame is materialized.** Lazy plans can point at files a later
  run overwrites; return a fresh read or force an action.
- **Storing state on an executor's local disk.** It must survive the run.
- **Using local time without a timezone.** Timestamps must be consistent.
- **Not planning a backfill.** You will eventually need to reprocess history from scratch.

## Performance tips

- Partition raw input by date so the filter reads less.
- Process bounded batches rather than the whole day at once.
- Keep the curated table compacted; small files slow every incremental read.
- Cache nothing in a single-pass job.
- Use Parquet and partition the curated output by a common filter column.
- Log the watermark and row counts so a run can be audited.

## Interview questions

**1. What is a high-water mark?**

The maximum value already processed, stored between runs. The next run reads values above it. It turns a full reload into a delta read.

**2. Why `>` and not `>=`?**

With `>` you assume each timestamp is processed once. With `>=` you re-read the boundary row, so you must deduplicate to stay correct. Both are valid; the choice must match the dedupe strategy.

**3. How do you handle late-arriving events?**

Process by ingestion time instead of event time, keep a look-back window (watermark minus 24 hours) and dedupe, or use Structured Streaming with a watermark. Pure `event_time > max` cannot see an event older than the maximum.

**4. How do you make the pipeline idempotent?**

Deduplicate by business key on every run and overwrite the curated table (or merge by key). Running the same input twice produces the same table.

**5. Where can a crash leave inconsistent state?**

If the state is written before the data, a crash loses events. Write the data first, then the watermark; on retry you reprocess and dedupe.

**6. Why not use Structured Streaming here?**

If the source is a directory of new files and you need continuous processing, streaming is a good fit. This batch design is simpler to schedule, backfill and test, and works when the files arrive irregularly.

**7. How would you backfill?**

Reset the watermark and process raw files in date order, or run a separate job with an explicit start and end date and merge the result.

**8. How do you test it?**

Run batch 1, assert count and watermark; add batch 2 with an update, assert the update wins; run again with no new data, assert nothing changes.

## Practice exercises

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

Run with `pytest -q`. Then add a test with a late event and decide how the pipeline should behave.

## Summary

Incremental processing = a watermark + deduplication + a safe write order. It reads only the delta, keeps the table correct on retries, and fails predictably. The watermark is powerful but blind to late events, so document the assumption or extend the design.

See also [Incremental load with a high-water mark](../../cookbook.html#k-002) — to load incrementally with a high-water mark.
