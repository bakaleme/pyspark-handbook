---
title: Production Failure Recovery
summary: Classify failures, retry safely, resume from checkpoints and backfill without duplicates.
minutes: 16
level: Advanced
tags: [spark, production, recovery, retries, backfill, resilience]
---

## What is it?

**Failure recovery** is the plan for when a job dies: retry, resume, repair or replay. A failed job nobody notices is an outage and a retried job that duplicates rows is corruption, so recovery is a design property built from retries, checkpoints, idempotent writes and dead letters.

## Example

A nightly job writes daily sales partitions. An executor runs out of memory on one skewed day halfway through the write. With dynamic partition overwrite the retry replaces the affected days, and with a checkpoint and an idempotent sink the job resumes without duplicates; the bad day is isolated and reprocessed after the skew is fixed.

## How it works

- Classify the failure: transient (network, timeout, spot loss) retried with backoff; resource (OOM, disk full) needs tuning; data (bad file, schema change) is quarantined and replayed; logic bugs stop the job until fixed.
- Spark already retries failed tasks (`spark.task.maxFailures`, default 4) and stages (`spark.stage.maxConsecutiveAttempts`, default 4).
- Orchestrators retry whole runs, so make the write idempotent first.
- Checkpoints resume streams from the last committed batch.
- A **dead letter** path keeps records that cannot be processed; a **backfill** reprocesses a known range with fixed code.

## Code

```python
import os
import tempfile
import time
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "sales")
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")

daily = spark.createDataFrame(
    [("2024-01-15", 100.0), ("2024-01-16", 50.0)],
    ["order_date", "amount"],
).groupBy("order_date").agg(F.sum("amount").alias("total"))

def with_retries(fn, attempts=3, base_delay=1.0):
    for attempt in range(1, attempts + 1):
        try:
            return fn()
        except Exception as exc:
            if attempt == attempts:
                raise
            delay = base_delay * (2 ** (attempt - 1))
            print(f"attempt {attempt} failed: {exc}; retrying in {delay:.0f}s")
            time.sleep(delay)

def write_result():
    daily.write.mode("overwrite").partitionBy("order_date").parquet(path)

with_retries(write_result)
spark.read.parquet(path).orderBy("order_date").show()
```

| Line | What it does |
| --- | --- |
| 1-4 | Imports path, time and Spark helpers. |
| 6-8 | Creates a temp path and enables dynamic partition overwrite. |
| 10-13 | Builds daily totals from two orders. |
| 15-16 | Defines a retry wrapper and counts attempts from 1 to the limit. |
| 17-19 | Runs the work and returns on success; catches any exception. |
| 20-21 | Re-raises when the last attempt fails, so the error is not hidden. |
| 22-24 | Computes exponential backoff, logs the failed attempt and sleeps before retrying. |
| 26-27 | Defines the write as a safe, partitioned overwrite. |
| 29-30 | Runs the write through the retry wrapper and shows the result. |

Expected output:

```output
+----------+-----+
|order_date|total|
+----------+-----+
|2024-01-15|100.0|
|2024-01-16| 50.0|
+----------+-----+
```

## Common mistakes

- Retrying forever, when poison data never succeeds. Cap attempts.
- Retrying before making the write idempotent, which duplicates rows.
- Restarting a stream without a checkpoint, so it reprocesses or skips data.
- Retrying an executor OOM without fixing memory or skew; it fails the same way.

## Practice

```quiz
{
  "question": "What should be true before retrying a failed write?",
  "options": ["The write is idempotent", "The cluster is bigger", "The data is cached", "The checkpoint is deleted"],
  "answer": 0,
  "explanation": "A retry can replay the same work; only an idempotent write keeps the result correct."
}
```

```exercise
{
  "title": "Add a retry wrapper",
  "prompt": "Wrap write_result in up to 3 attempts with exponential backoff.",
  "starter": "with_retries(...)",
  "solution": "with_retries(write_result, attempts=3, base_delay=1.0)",
  "explanation": "The wrapper retries transient failures and re-raises after the final attempt."
}
```

## Summary

Recover from failures by classifying them, retrying only safe work, resuming from checkpoints and backfilling known ranges. Idempotent writes are the foundation; dead letters and verification close the loop.

See also [Backfill a single date partition](../../cookbook.html#k-013) — to backfill a single date partition after a failure.
