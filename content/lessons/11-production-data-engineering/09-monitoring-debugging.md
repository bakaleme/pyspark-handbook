---
title: Monitoring and Debugging
summary: Track freshness, volume, quality and duration, then debug failures with evidence instead of guesses.
minutes: 15
level: Advanced
tags: [spark, production, monitoring, debugging, metrics, alerting]
---

## What is it?

**Monitoring** watches a pipeline while it runs: metrics, logs and alerts.
**Debugging** finds the cause when something is wrong.

```text
monitoring: is the data fresh, complete, correct and on time?
debugging:  why is it late, empty, wrong or failed?
```

## Why do we need it?

Pipelines fail in quiet ways. A job succeeds but writes zero rows. A partition stops
updating. Runtime doubles every week.

Without monitoring you learn from a user complaint. With it, you learn from an alert and
have the evidence to fix the cause.

## A simple real-world example

A dashboard shows yesterday's revenue. An alert fires: the orders table has not changed
in 3 hours. The engineer checks the metrics:

- Last successful run: 3 hours ago.
- Input rows: 0.
- Upstream file: missing.

The pipeline was fine. The source export failed. The alert pointed to the real problem in
minutes.

## How it works

```text
each run ──▶ metrics (rows, freshness, duration, quality, status) ──▶ metrics table
                    │
                    ├── dashboards
                    └── alerts (freshness, volume drop, failures)

failure ──▶ logs + Spark UI + metrics ──▶ root cause ──▶ fix ──▶ rerun
```

Track these signals:

| Signal | Question |
| --- | --- |
| Freshness | When was the newest record written? |
| Volume | Is the row count in the expected range? |
| Quality | Did the checks pass? |
| Duration | Is the run getting slower? |
| Failures | Did the job fail, and where? |

Debugging order:

1. Read the error and the stack trace.
2. Check the input: does the file or table exist? Is it empty? Did the schema change?
3. Run the query on a small sample.
4. Read `explain()` and the Spark UI: skew, spill, shuffle.
5. Compare with the last successful run.

**Spark 4.3 / Databricks:** Spark Connect REST endpoints expose operation IDs for end-to-end request attribution across client and server. On Databricks, Databricks Query Profile provides query-level timing and execution evidence.

## PySpark syntax

```python
from pyspark.sql import functions as F

metrics = spark.createDataFrame(
    [(run_id, "orders", rows, str(max_ts), duration, "success")],
    ["run_id", "dataset", "rows", "max_updated_at", "duration_s", "status"],
)
metrics.write.mode("append").parquet(metrics_path)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 18 | Counts the output rows for the volume metric. |
| 19 | Finds the newest timestamp for freshness. |
| 28 | Converts the age of the newest record to minutes. |
| 30–31 | Fails the run when the data is too old. |

## Sample input

```text
orders
id | updated_at
1  | now - 5 minutes
2  | now - 5 minutes
```

## Expected output

```output
freshness lag (minutes): 5.0

+-------------+-------+----+-------------------+----------+------+
|       run_id|dataset|rows|     max_updated_at|duration_s|status|
+-------------+-------+----+-------------------+----------+------+
|2024-01-15-10| orders|   2|  (now - 5 minutes)|      1.42|success|
+-------------+-------+----+-------------------+----------+------+
```

## Common mistakes

- **Only alerting on job failure**: a successful but empty run is worse.
- **No freshness check**: stale data looks fine.
- **No run id**: logs from different runs mix.
- **Alert fatigue**: too many low-value alerts get ignored.
- **Debugging by guessing**: check input, plan and UI first.
- **Not keeping metrics history**: you cannot see a slow regression.
- **Logging full DataFrames**: slow and risky. Log counts and samples.

## Performance tips

- Compute metrics in the same pass when possible; each count is a job.
- Cache a DataFrame if you count it several times.
- Keep alert thresholds tied to the SLA, not to fear.
- Sample logs instead of logging everything.
- Store metrics in a small table and keep them cheap to query.

## Interview questions

1. Which metrics would you monitor for a daily pipeline?
2. How do you detect stale data?
3. What is the difference between a failed run and a bad run?
4. How do you debug an out-of-memory failure?
5. Why is a run id useful in logs and metrics?

## Practice exercises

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

Monitor freshness, volume, quality, duration and failures; keep the metrics; alert on
what matters. When something breaks, debug with evidence: input, sample, explain plan,
Spark UI and the last good run.

See also [Production Failure Recovery](production-failure-recovery.html) — for recovering when a production job fails.
