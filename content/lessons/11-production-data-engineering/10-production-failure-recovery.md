---
title: Production Failure Recovery
summary: Classify failures, retry safely, resume from checkpoints and backfill without duplicates.
minutes: 16
level: Advanced
tags: [spark, production, recovery, retries, backfill, resilience]
---

## What is it?

**Failure recovery** is the plan for when a job dies: retry, resume, repair or replay.

```text
failure ──▶ classify ──▶ retry / fix / backfill ──▶ verify ──▶ resume
```

Every pipeline at scale fails. The difference is how quickly and safely it recovers.

## Why do we need it?

A failed job that nobody notices is a data outage. A retried job that duplicates rows is
a data corruption. A manual restart that loses a partition is worse than the original
failure.

Recovery is a design property: retries, checkpoints, idempotent writes and dead letters.

## A simple real-world example

A nightly job writes daily sales partitions. An executor runs out of memory on one
skewed day, halfway through the write.

With dynamic partition overwrite, the retry replaces the affected days. With a
checkpoint and an idempotent sink, the job resumes without duplicates. The bad day is
isolated and reprocessed separately after the skew is fixed.

## How it works

```text
failure
  │
  ├── transient (network, timeout, spot loss) ──▶ retry with backoff
  │
  ├── resource (OOM, disk full) ──▶ tune memory/partitions, retry
  │
  ├── data (bad file, schema change) ──▶ quarantine, fix, replay
  │
  └── logic (bug) ──▶ stop, fix, backfill
```

- Spark already retries failed tasks (`spark.task.maxFailures`, default 4) and stages
  (`spark.stage.maxConsecutiveAttempts`, default 4).
- Orchestrators retry whole runs. Make the write idempotent first.
- Checkpoints resume streams from the last committed batch.
- A **dead letter** path keeps records that cannot be processed.
- A **backfill** reprocesses a known range with the fixed code.

## PySpark syntax

```python
import time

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
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 15 | Defines a retry wrapper around any function. |
| 16 | Counts attempts from 1 to the limit. |
| 17–18 | Runs the work and returns on success. |
| 20–21 | Re-raises when the last attempt fails, so the error is not hidden. |
| 22–24 | Computes an exponential backoff delay, logs the failed attempt, and sleeps before retrying. |

## Sample input

```text
daily
order_date | total
2024-01-15 | 100.0
2024-01-16 | 50.0
```

## Expected output

```output
+----------+-----+
|order_date|total|
+----------+-----+
|2024-01-15|100.0|
|2024-01-16| 50.0|
+----------+-----+
```

## Common mistakes

- **Retrying forever**: poison data never succeeds. Cap attempts.
- **Retrying before making the write idempotent**: duplicates.
- **Restarting without a checkpoint**: the stream reprocesses or skips data.
- **Ignoring executor OOM**: the retry fails the same way. Fix memory or skew.
- **No alert after final failure**: the pipeline stays down silently.
- **Backfilling the whole history for one bad day**: expensive and risky.
- **No verification after recovery**: you assume it worked.

## Performance tips

- Use exponential backoff and a cap.
- Isolate bad partitions and process them separately.
- Fix skew or memory before retrying an OOM.
- Keep checkpoint and output storage durable.
- Verify row counts and freshness after a recovery.

## Interview questions

1. Which failures are safe to retry?
2. Why must writes be idempotent before retries?
3. How does a checkpoint help recovery?
4. What is a dead letter queue?
5. How would you backfill one day without touching the rest?

## Practice exercises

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

Recover from failures by classifying them, retrying only safe work, resuming from
checkpoints and backfilling known ranges. Idempotent writes are the foundation; dead
letters and verification close the loop.

See also [Backfill a single date partition](../../cookbook.html#k-013) — to backfill a single date partition after a failure.
