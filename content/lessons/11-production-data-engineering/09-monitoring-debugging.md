---
title: Monitoring and Debugging
summary: Track freshness, volume, quality and duration, then debug failures with evidence instead of guesses.
minutes: 15
level: Advanced
tags: [spark, production, monitoring, debugging, metrics, alerting]
---

## What is it?

**Monitoring** watches a pipeline while it runs through metrics, logs and alerts; **debugging** finds the cause when something is wrong. Monitoring answers whether data is fresh, complete, correct and on time; debugging answers why it is late, empty, wrong or failed.

## Example

A dashboard shows yesterday's revenue and an alert fires because the orders table has not changed in three hours. The metrics show zero input rows and a missing upstream file, so the engineer sees within minutes that the source export failed, not the pipeline.

## How it works

- Track freshness, volume, quality, duration and failures on every run.
- Store metrics in a table and alert on thresholds tied to the SLA.
- Debug with evidence: read the error, check the input (exists, empty, schema changed), run on a small sample, read `explain()` and the Spark UI, and compare with the last good run.
- Spark 4.3 Spark Connect REST endpoints expose operation IDs for request attribution; Databricks Query Profile gives query-level timing and execution evidence.

## Code

```python
import os
import tempfile
import time
from datetime import datetime
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
metrics_path = os.path.join(tmp, "metrics")

run_id = "2024-01-15-10"
start = time.time()

df = (
    spark.createDataFrame([(1,), (2,)], ["id"])
    .withColumn("updated_at", F.current_timestamp() - F.expr("INTERVAL 5 MINUTES"))
)

rows = df.count()
max_ts = df.agg(F.max("updated_at")).first()[0]
duration = round(time.time() - start, 2)

metrics = spark.createDataFrame(
    [(run_id, "orders", rows, str(max_ts), duration, "success")],
    ["run_id", "dataset", "rows", "max_updated_at", "duration_s", "status"],
)
metrics.write.mode("append").parquet(metrics_path)

lag_minutes = (datetime.now() - max_ts).total_seconds() / 60
print("freshness lag (minutes):", round(lag_minutes, 1))
if lag_minutes > 60:
    raise ValueError(f"stale data: {lag_minutes:.0f} minutes")

spark.read.parquet(metrics_path).show(truncate=False)
```

| Line | What it does |
| --- | --- |
| 1-5 | Imports path, time, datetime and Spark helpers. |
| 7-8 | Creates a temporary directory and metrics path. |
| 10-11 | Sets a run id and records the start time. |
| 13-16 | Builds a small orders DataFrame with timestamps five minutes old. |
| 18-20 | Counts rows, finds the newest timestamp and measures duration. |
| 22-26 | Writes a metrics row with run id, dataset, volume, freshness, duration and status. |
| 28-31 | Computes freshness lag in minutes and fails when it exceeds 60. |
| 33 | Reads and shows the metrics table. |

Expected output:

```output
freshness lag (minutes): 5.0

+-------------+-------+----+-------------------+----------+------+
|       run_id|dataset|rows|     max_updated_at|duration_s|status|
+-------------+-------+----+-------------------+----------+------+
|2024-01-15-10| orders|   2|  (now - 5 minutes)|      1.42|success|
+-------------+-------+----+-------------------+----------+------+
```

## Common mistakes

- Alerting only on job failure; a successful but empty run is worse.
- Skipping a freshness check, so stale data looks fine.
- Logging full DataFrames, which is slow and risky; log counts and samples.
- Debugging by guessing instead of checking input, plan and UI first.

## Practice

```quiz
{
  "question": "A job succeeds but writes zero rows. Which check catches it first?",
  "options": ["Exit code", "Volume metric", "Shuffle partitions", "Compression codec"],
  "answer": 1,
  "explanation": "The exit code is zero, but a volume check compares the row count to the expected range."
}
```

```exercise
{
  "title": "Add a freshness gate",
  "prompt": "Compute the age in minutes of the newest updated_at and fail if it exceeds 60.",
  "starter": "max_ts = df.agg(...).first()[0]\nlag = ...\nif ...: raise",
  "solution": "max_ts = df.agg(F.max(\"updated_at\")).first()[0]\nlag = (datetime.now() - max_ts).total_seconds() / 60\nif lag > 60:\n    raise ValueError(f\"stale data: {lag:.0f} minutes\")",
  "explanation": "The gate turns a freshness SLA into an explicit failure with a useful message."
}
```

## Summary

Monitor freshness, volume, quality, duration and failures, keep the metrics, and alert on what matters. When something breaks, debug with evidence: input, sample, explain plan, Spark UI and the last good run.

See also [Production Failure Recovery](production-failure-recovery.html) — for recovering when a production job fails.
