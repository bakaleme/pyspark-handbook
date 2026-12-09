---
title: Late-Arriving Data
summary: Detect and reprocess records that show up after their day was already computed.
minutes: 15
level: Advanced
tags: [spark, production, late-data, incremental, partitioning, streaming]
---

## What is it?

**Late-arriving data** is data whose event time is older than expected, arriving after
the batch, window or partition that should contain it was already processed.

```text
event time: 2024-01-15      arrives: 2024-01-18
```

The record is valid, but it missed its day.

## Why do we need it?

Incremental pipelines assume "new data means new time". Late records break that:

- A daily aggregate for 2024-01-15 is already written.
- An incremental load keyed by ingestion time skips the record.
- A stream window was emitted and closed.

Without a late-data plan, numbers are quietly wrong.

## A simple real-world example

A payment service retries a failed upload. Two days of transactions arrive at once.
The daily revenue table for those days was already published.

The pipeline recomputes the last three days from the raw layer and overwrites those
partitions only. The dashboard corrects itself.

## How it works

```text
raw events (event_time)
   │
   ├── on-time ──▶ aggregate day D ──▶ publish
   │
   └── late ─────▶ detect (event_time < last processed)
                      │
                      ▼
                recompute affected days from raw
                      │
                      ▼
                overwrite only those partitions (idempotent)
```

Batch strategies:

- Keep raw data long enough to recompute.
- Use a lookback window: reprocess the last N days every run.
- Reprocess only affected partitions with dynamic partition overwrite.
- Use Type 2 history when the dimension value at event time matters.

Streaming strategies:

- Allow lateness with a watermark.
- Use `update` mode for results that can change.
- Deduplicate with `dropDuplicatesWithinWatermark`.
- Write late events to a separate path for reprocessing.

## PySpark syntax

```python
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")

affected = raw.filter(F.col("order_date") >= start_date)
daily = affected.groupBy("order_date").agg(F.sum("amount").alias("total"))
daily.write.mode("overwrite").partitionBy("order_date").parquet(curated_path)
```

## Commonly used code

```python
import os
import tempfile
from datetime import timedelta
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
raw_path = os.path.join(tmp, "raw")
curated_path = os.path.join(tmp, "curated")
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")

raw = spark.createDataFrame(
    [("2024-01-15", 100.0), ("2024-01-16", 50.0), ("2024-01-17", 25.0)],
    ["order_date", "amount"],
).withColumn("order_date", F.to_date("order_date"))
raw.write.mode("overwrite").parquet(raw_path)

# a late record for the 15th arrives now
late = spark.createDataFrame([("2024-01-15", 30.0)], ["order_date", "amount"]) \
    .withColumn("order_date", F.to_date("order_date"))
late.write.mode("append").parquet(raw_path)

# recompute the last 2 days from raw and overwrite only those partitions
source = spark.read.parquet(raw_path)
max_date = source.agg(F.max("order_date")).first()[0]
start_date = max_date - timedelta(days=2)

daily = (
    source.filter(F.col("order_date") >= start_date)
          .groupBy("order_date")
          .agg(F.sum("amount").alias("total"))
)
daily.write.mode("overwrite").partitionBy("order_date").parquet(curated_path)

spark.read.parquet(curated_path).orderBy("order_date").show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 24 | Finds the newest date in the raw data. |
| 25 | Computes a two-day lookback window. |
| 27–31 | Recomputes totals for every affected day, including late rows. |
| 32 | Replaces only the partitions present in the result, thanks to dynamic overwrite (enabled on line 9). |

## Sample input

```text
raw
order_date | amount
2024-01-15 | 100.0
2024-01-16 | 50.0
2024-01-17 | 25.0
2024-01-15 | 30.0   (late arrival)
```

## Expected output

```output
+----------+-----+
|order_date|total|
+----------+-----+
|2024-01-15|130.0|
|2024-01-16| 50.0|
|2024-01-17| 25.0|
+----------+-----+
```

## Common mistakes

- **A watermark shorter than real lateness**: late data is dropped silently.
- **No lookback window**: the already-written day is never revisited.
- **Updating progress before handling late data**: the old day is skipped forever.
- **Overwriting the whole table for one late day**: expensive and risky.
- **Using processing time as event time**: lateness is invisible.
- **Ignoring late data metrics**: you never know how much was lost.

## Performance tips

- Partition curated tables by event date.
- Keep the lookback small and based on measured lateness.
- Recompute only affected partitions.
- Make the rewrite idempotent (dynamic overwrite or a merge).
- In streams, tune the watermark against real delay rather than a guess.

## Interview questions

1. What is the difference between event time and processing time?
2. How does a watermark handle late data?
3. How would you reprocess one late day in a partitioned table?
4. Why is dynamic partition overwrite useful here?
5. What metrics would tell you late data is a problem?

## Practice exercises

```quiz
{
  "question": "Why is a lookback window used in daily incremental jobs?",
  "options": ["To speed up reads", "To recompute recent days that may have received late data", "To reduce file size", "To avoid checkpoints"],
  "answer": 1,
  "explanation": "Reprocessing the last few days catches records that arrived after their day was first computed."
}
```

```exercise
{
  "title": "Recompute two days",
  "prompt": "Recompute daily totals for the last two days of raw and overwrite only those partitions.",
  "starter": "max_date = ...\nstart = ...\ndaily = ...\ndaily.write...",
  "solution": "spark.conf.set(\"spark.sql.sources.partitionOverwriteMode\", \"dynamic\")\nmax_date = raw.agg(F.max(\"order_date\")).first()[0]\nstart = max_date - timedelta(days=2)\ndaily = raw.filter(F.col(\"order_date\") >= start).groupBy(\"order_date\").agg(F.sum(\"amount\").alias(\"total\"))\ndaily.write.mode(\"overwrite\").partitionBy(\"order_date\").parquet(curated_path)",
  "explanation": "The filter limits the recompute, and dynamic overwrite replaces only the recomputed days."
}
```

## Summary

Late data is valid data that missed its window. Detect it with event time, recompute a
bounded lookback from raw, and overwrite affected partitions idempotently. In streams,
size the watermark from measured lateness and keep a reprocessing path.

See also [Handle late-arriving data](../../cookbook.html#k-007) — to handle rows that arrive after their window.
