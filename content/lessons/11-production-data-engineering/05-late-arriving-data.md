---
title: Late-Arriving Data
summary: Detect and reprocess records that show up after their day was already computed.
minutes: 15
level: Advanced
tags: [spark, production, late-data, incremental, partitioning, streaming]
---

## What is it?

**Late-arriving data** is data whose event time is older than expected: it arrives after the batch, window or partition that should contain it was already processed. The record is valid, but it missed its day.

## Example

A payment service retries a failed upload, so two days of transactions arrive at once after the daily revenue table was already published. The pipeline recomputes the last three days from the raw layer and overwrites only those partitions, and the dashboard corrects itself.

## How it works

- Keep raw data long enough to recompute.
- Use a lookback window: reprocess the last N days every run.
- Enable `spark.sql.sources.partitionOverwriteMode` as `dynamic` and overwrite only affected partitions.
- Use Type 2 history when the dimension value at event time matters.
- In streams, allow lateness with a watermark, use `update` mode, and deduplicate with `dropDuplicatesWithinWatermark`.

## Code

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

| Line | What it does |
| --- | --- |
| 1-4 | Imports date and path helpers and Spark functions. |
| 6-9 | Creates temp paths and enables dynamic partition overwrite. |
| 11-15 | Creates raw daily rows and writes them as Parquet. |
| 17-20 | Appends a late record for 2024-01-15. |
| 23-25 | Reads raw and computes a two-day lookback window from the newest date. |
| 27-31 | Recomputes totals for affected days, including late rows. |
| 32 | Replaces only the partitions present in the result, thanks to dynamic overwrite. |
| 34 | Reads and shows the curated table ordered by date. |

Expected output:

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

- Using a watermark shorter than real lateness, so late data is dropped silently.
- Having no lookback window, so an already-written day is never revisited.
- Updating progress before handling late data, so the old day is skipped forever.
- Overwriting the whole table for one late day instead of the affected partitions.

## Practice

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

Late data is valid data that missed its window. Detect it with event time, recompute a bounded lookback from raw, and overwrite affected partitions idempotently. In streams, size the watermark from measured lateness and keep a reprocessing path.

See also [Handle late-arriving data](../../cookbook.html#k-007) — to handle rows that arrive after their window.
