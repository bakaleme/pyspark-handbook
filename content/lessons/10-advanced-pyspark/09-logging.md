---
title: Logging
summary: Record what a job read, wrote and how long it took, so failures can be understood later.
minutes: 13
level: Advanced
tags: [spark, advanced, logging, observability, debugging]
---

## What is it?

**Logging** is writing structured messages about a job's progress: input paths, row
counts, durations, warnings and errors.

```python
import logging
logger = logging.getLogger("orders-etl")
logger.info("read rows=%d path=%s", rows, path)
```

Spark itself logs through log4j2 in the JVM. Your Python code logs through the standard
`logging` module.

## Why do we need it?

A job that failed at 2 a.m. needs a story: what did it read, how much, what changed, how
long did each step take? Without logs you re-run it and guess.

Logs also feed alerts, audits and performance history. They are often the only evidence
after the Spark UI is gone.

## A simple real-world example

An ETL job runs hourly. Its log lines:

```text
INFO orders-etl run_id=2024-01-15-10 input=s3://lake/orders/ rows=152340 duration=42.1s
INFO orders-etl quarantine=12 written=s3://lake/orders_clean/
ERROR orders-etl run_id=2024-01-15-11 failed at join: AnalysisException ...
```

An alert fires on `ERROR`, and an engineer sees the run id, the step and the input.

## How it works

```text
driver Python code ──▶ logging module ──▶ driver stdout/stderr ──▶ log store
executor Python    ──▶ logging module ──▶ executor stderr   ──▶ log store
JVM (Spark)        ──▶ log4j2         ──▶ driver/executor logs ──▶ log store
```

- Python logging is configured per process. `basicConfig` affects the driver.
- Executors are separate processes; their logs go to executor stderr.
- Spark's own logs are controlled by log4j2 and `spark.sparkContext.setLogLevel`.
- Cluster managers (YARN, Kubernetes) collect stdout and stderr.
- Structured messages (key=value or JSON) are easier to search and alert on.

## PySpark syntax

```python
import logging

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("orders-etl")

spark.sparkContext.setLogLevel("WARN")
```

## Commonly used code

```python
import logging
import os
import tempfile
import time

tmp = tempfile.mkdtemp()
out_path = os.path.join(tmp, "orders")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logger = logging.getLogger("orders-etl")
spark.sparkContext.setLogLevel("WARN")

def run_etl(run_id, source_df, out_path):
    start = time.time()
    logger.info("run_id=%s stage=start out=%s", run_id, out_path)
    try:
        clean = source_df.filter("amount IS NOT NULL")
        rows = clean.count()
        clean.write.mode("overwrite").parquet(out_path)
        logger.info(
            "run_id=%s stage=done rows=%d duration=%.2fs",
            run_id, rows, time.time() - start,
        )
        return rows
    except Exception:
        logger.exception("run_id=%s stage=write failed", run_id)
        raise

df = spark.createDataFrame([(1, 10.0), (2, None)], ["id", "amount"])
run_etl("local-001", df, out_path)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 9–12 | Sets the minimum level and output format for the driver. |
| 13 | Creates a named logger so messages can be filtered. |
| 18 | Logs a structured start message with parameters, not an f-string. |
| 29–30 | Logs the error with its stack trace, then re-raises. |

## Sample input

```text
df: (1, 10.0), (2, None)
out_path: /tmp/orders
```

## Expected output

```output
2024-01-15 10:00:00,123 INFO orders-etl run_id=local-001 stage=start out=/tmp/orders
2024-01-15 10:00:02,456 INFO orders-etl run_id=local-001 stage=done rows=1 duration=2.33s
```

## Common mistakes

- **`print()` instead of logging**: no level, no timestamp, no filtering.
- **Logging entire DataFrames**: huge, slow and may leak personal data.
- **Logging secrets or full connection strings**: redact them.
- **Logging inside a UDF**: one line per row floods the logs.
- **No run id**: messages from parallel runs get mixed.
- **Only logging errors**: you need the input size and stage durations too.
- **Leaving Spark at INFO**: the noise hides your own messages.

## Performance tips

- Log at stage boundaries, not per row.
- Prefer counts and durations over samples of data.
- Use `logger.exception` inside `except` to keep the stack trace.
- Set `WARN` for Spark when debugging your own job.
- Ship logs to a searchable store and alert on `ERROR`.

## Interview questions

1. Where do executor logs go?
2. How do you change Spark's log level?
3. Why is structured logging better than print?
4. What should an ETL log line contain?
5. Why is logging inside a UDF a bad idea?

## Practice exercises

```quiz
{
  "question": "Which call logs an error together with its stack trace?",
  "options": ["logger.info", "logger.warning", "logger.exception", "print"],
  "answer": 2,
  "explanation": "logger.exception is meant to be used inside an except block and includes the traceback."
}
```

```exercise
{
  "title": "Log a pipeline step",
  "prompt": "Wrap a write in try/except that logs the failure with the run id and re-raises.",
  "starter": "try:\n    df.write...\nexcept Exception:\n    ...",
  "solution": "try:\n    df.write.mode(\"overwrite\").parquet(out_path)\nexcept Exception:\n    logger.exception(\"run_id=%s stage=write failed\", run_id)\n    raise",
  "explanation": "The log records context and the traceback, and re-raising keeps the job failure visible."
}
```

## Summary

Log the story of a run: run id, inputs, row counts, durations and failures. Use Python
logging on the driver, log4j2 for Spark, structured messages for search, and keep noisy
data and secrets out of the logs.

See also [Error Handling](error-handling.html) — for catching failures before logging them.
