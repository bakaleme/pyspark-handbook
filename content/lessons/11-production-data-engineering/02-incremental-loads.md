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

An **incremental load** copies only the data that changed since the previous run,
instead of reloading everything.

Two common strategies:

- **High-water mark**: remember the maximum `updated_at` and read rows after it.
- **Key anti-join**: remember the keys already loaded and read the rest.

```python
new_rows = source.join(processed_keys, "order_id", "left_anti")
```

## Why do we need it?

A full reload of a 2 TB table every hour is wasteful. Incremental loads reduce runtime,
cost and the blast radius of a failure.

They also make late data and retries manageable, if the progress marker is stored
carefully.

## A simple real-world example

An orders table gets new and updated rows all day. Every hour, a job loads the rows
whose `updated_at` is newer than the last successful run.

A late refund from yesterday arrives with an old `updated_at`. The job uses a one-day
overlap window so it is not missed, and deduplicates by order id.

## How it works

```text
state: last_loaded = 2024-01-15 10:00
                │
source ─────────┼──▶ rows with updated_at >= last_loaded - overlap
                │
                ▼
        dedupe by key ──▶ write (merge or append)
                │
                ▼
        state: last_loaded = max(updated_at)   (only after a successful write)
```

Rules that keep it correct:

- Store the marker **after** the write succeeds, never before.
- Handle ties: `>` can miss rows with the exact same timestamp. Use `>=` plus dedupe.
- Overlap for late data, then deduplicate.
- Make the write idempotent so a retry does not duplicate rows.
- Keep the source of truth for processed keys if deletes matter.
- **On Databricks:** Use Auto Loader (`cloudFiles`) over Unity Catalog Volumes (`/Volumes/...`) for file ingestion, or Spark Declarative Pipelines streaming tables for managed incremental loads.

## PySpark syntax

```python
last = spark.read.parquet(state_path).first()["last_loaded"]

new = (
    source.filter(F.col("updated_at") >= F.lit(last))
          .dropDuplicates(["order_id"])
)

new.write.mode("append").parquet(target_path)
```

## Commonly used code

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
spark.read.parquet(target_path).count()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 16 | Reads the full source snapshot. |
| 18 | Reads the keys already loaded. |
| 19 | Keeps source rows whose key is not in the target. |
| 21 | Appends only those new rows. |

## Sample input

```text
run 1 source: (1, 100.0, 10:00), (2, 50.0, 11:00)
run 2 source: the same rows plus (3, 75.0, 12:00)
```

## Expected output

```output
first run: 2
second run: 1
target count: 3
```

## Common mistakes

- **Saving the watermark before the write**: a failed write loses rows forever.
- **Using `>` on a timestamp**: rows sharing the last timestamp are skipped.
- **No overlap for late data**: yesterday's correction never arrives.
- **No dedupe**: an overlapping window loads the same row twice.
- **Ignoring deletes**: an anti-join never removes rows.
- **Comparing strings to timestamps**: silent type mismatches.
- **Assuming the source is immutable**: updates to old rows need a merge, not an append.

## Performance tips

- Partition the source by date and filter by it when possible.
- Broadcast the processed-keys DataFrame when it is small.
- Keep overlap small but larger than the real lateness.
- Use an upsert (`MERGE`) when rows can change.
- Store progress in a table, not a file on one machine, for concurrent runs.

## Interview questions

1. What is a high-water mark?
2. Why store progress only after a successful write?
3. How do you handle rows with the same timestamp?
4. How do you handle late-arriving data?
5. When is a key anti-join better than a timestamp?

## Practice exercises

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

Incremental loads process only what changed. Use a timestamp watermark or a key
anti-join, overlap for late data, deduplicate, and save progress only after a successful,
idempotent write.

See also [Incremental load with a high-water mark](../../cookbook.html#k-002) — to load only new rows past a high-water mark.
