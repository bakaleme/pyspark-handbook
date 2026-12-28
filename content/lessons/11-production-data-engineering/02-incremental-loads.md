---
title: Incremental Loads
summary: Process only new or changed rows since the last successful run, and store progress safely.
minutes: 16
level: Advanced
tags: [spark, production, incremental, watermark, idempotency]
video: incremental-processing
videoCaption: "A source table keeps growing every minute"
chapters:
  - { time: 0, label: "A source table keeps growing every minute" }
  - { time: 5, label: "The watermark remembers what was already pro…" }
  - { time: 10, label: "Only rows newer than the watermark flow thro…" }
  - { time: 19, label: "New rows are appended to the existing output" }
  - { time: 25, label: "The watermark advances as the output is writ…" }
  - { time: 31, label: "Everything before it is skipped next time" }
  - { time: 38, label: "Incremental" }
---

## What is it?

An **incremental load** copies only the rows that changed since the previous run instead of reloading everything. Two common strategies are a **high-water mark** (remember the maximum `updated_at` and read rows after it) and a **key anti-join** (remember loaded keys and read the rest).

## Example

An orders table receives new and updated rows all day. Every hour the job reads rows newer than the last successful run, using a one-day overlap so a late refund from yesterday is not missed, then deduplicates by order id.

## How it works

- Store the progress marker only after the write succeeds, never before.
- Handle ties: use `>=` plus dedupe, because `>` can miss rows sharing the last timestamp.
- Overlap for late data, then deduplicate by key.
- Make the write idempotent so a retry does not duplicate rows.
- On Databricks, use Auto Loader (`cloudFiles`) over Unity Catalog Volumes, or streaming tables for managed incremental loads.

## Code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
source_path = os.path.join(tmp, "source")
target_path = os.path.join(tmp, "target")

source = spark.createDataFrame(
    [(1, 100.0, "2024-01-15 10:00:00"), (2, 50.0, "2024-01-15 11:00:00")],
    ["order_id", "amount", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))
source.write.mode("overwrite").parquet(source_path)

def incremental_load(spark, source_path, target_path):
    src = spark.read.parquet(source_path)
    if os.path.exists(target_path):
        done = spark.read.parquet(target_path).select("order_id")
        new = src.join(done, "order_id", "left_anti")
        if new.count():
            new.write.mode("append").parquet(target_path)
    else:
        new = src
        new.write.mode("overwrite").parquet(target_path)
    return new

first = incremental_load(spark, source_path, target_path)
print("first run:", first.count())

extra = spark.createDataFrame([(3, 75.0, "2024-01-15 12:00:00")],
                              ["order_id", "amount", "updated_at"]) \
    .withColumn("updated_at", F.to_timestamp("updated_at"))
extra.write.mode("append").parquet(source_path)

second = incremental_load(spark, source_path, target_path)
print("second run:", second.count())
print("target count:", spark.read.parquet(target_path).count())
```

| Line | What it does |
| --- | --- |
| 1-3 | Imports path helpers and Spark functions. |
| 5-7 | Creates temporary paths for the source and target. |
| 9-13 | Creates a source orders table and writes it as Parquet. |
| 15-25 | Defines the incremental load: append only keys missing from the target. |
| 16 | Reads the full source snapshot. |
| 17-21 | On later runs, anti-joins against loaded keys and appends only new rows. |
| 22-24 | On the first run, writes all rows with overwrite. |
| 27-28 | Runs the load once and prints the row count. |
| 30-33 | Adds one new order to the source. |
| 35-37 | Runs again and prints the new count and final target count. |

Expected output:

```output
first run: 2
second run: 1
target count: 3
```

## Common mistakes

- Saving the watermark before the write, so a failed write loses rows forever.
- Filtering with `>` on a timestamp, which skips rows sharing the last timestamp.
- Having no overlap or dedupe, so late or retried rows are missed or doubled.
- Comparing strings to timestamps, which causes silent type mismatches.

## Practice

```quiz
{
  "question": "Why can a strict > filter on updated_at miss rows?",
  "options": ["It reads too much", "Several rows can share the last timestamp", "It breaks the schema", "It always shuffles"],
  "answer": 1,
  "explanation": "If the next batch has rows with exactly the saved timestamp, > excludes them. Use >= with dedupe."
}
```

```exercise
{
  "title": "Anti-join incremental load",
  "prompt": "Load only source rows whose order_id is not already in target.",
  "starter": "done = target.select(\"order_id\")\nnew = source...",
  "solution": "done = target.select(\"order_id\")\nnew = source.join(done, \"order_id\", \"left_anti\")\nnew.write.mode(\"append\").parquet(target_path)",
  "explanation": "The left anti join keeps source keys that do not exist in the target, and append adds only those rows."
}
```

## Summary

Incremental loads process only what changed. Use a timestamp watermark or a key anti-join, overlap for late data, deduplicate, and save progress only after a successful, idempotent write.

See also [Incremental load with a high-water mark](../../cookbook.html#k-002) — to load only new rows past a high-water mark.
