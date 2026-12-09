---
title: Error Handling
summary: Capture bad records, catch failures at the right place, and retry only safe work.
minutes: 15
level: Advanced
tags: [spark, advanced, error-handling, data-quality, quarantine, retries]
---

## What is it?

Error handling in Spark means deciding what happens when data is malformed or a job
fails:

- Bad rows can be kept, dropped or sent to a quarantine path.
- Exceptions can be caught and retried.
- Failed jobs can be restarted from a checkpoint.

```python
try:
    df.count()
except Exception as exc:
    print("job failed:", exc)
```

## Why do we need it?

Production data is dirty. One malformed CSV row should not kill a six-hour job. A
transient network error should not require a manual restart. A logic error should not be
silently swallowed.

Good error handling separates three cases: retryable, bad data, and real bugs.

## A simple real-world example

A nightly job reads partner CSVs. Some rows have text in the amount column. Some files
are missing. S3 occasionally times out.

The job:

1. Reads with `PERMISSIVE` mode and a `_corrupt_record` column.
2. Writes bad rows to a quarantine folder.
3. Retries transient read failures.
4. Fails loudly if more than 5% of rows are bad.

## How it works

```text
read (permissive)
   │
   ├── good rows ──▶ transform ──▶ write
   │
   └── bad rows  ──▶ quarantine + metrics
                        │
                    threshold exceeded? ──▶ fail the job

action fails ──▶ retryable? ── yes ──▶ retry with backoff
                    │
                    no ──▶ raise and alert
```

- Spark is lazy: many errors appear only when an action runs.
- Parse errors happen at read time; logic and resource errors happen at actions.
- `PERMISSIVE` keeps bad rows (with `_corrupt_record`), `DROPMALFORMED` drops them,
  `FAILFAST` raises.
- `badRecordsPath` writes malformed records to files for later inspection.
- **Spark 4 ANSI mode (default on):** a bad `cast` throws instead of returning null — use `try_cast` and `try_to_date` for dirty data. Spark 4.3 can optionally include local variables in Python UDF tracebacks (`SPARK-57271`).
- Retries are only safe when the write is idempotent.

## PySpark syntax

```python
from pyspark.sql.utils import AnalysisException

df = spark.read.csv(
    path,
    header=True,
    schema=schema,
    mode="PERMISSIVE",
    columnNameOfCorruptRecord="_corrupt_record",
)

try:
    df.write.mode("overwrite").parquet(out)
except AnalysisException as exc:
    print("analysis error:", exc)
```

## Commonly used code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
csv_path = os.path.join(tmp, "orders.csv")
quarantine = os.path.join(tmp, "quarantine")

with open(csv_path, "w") as f:
    f.write("id,amount\n")
    f.write("1,10.5\n")
    f.write("2,not-a-number\n")

schema = "id INT, amount DOUBLE, _corrupt_record STRING"
raw = spark.read.csv(
    csv_path,
    header=True,
    schema=schema,
    mode="PERMISSIVE",
    columnNameOfCorruptRecord="_corrupt_record",
)
raw.cache()

bad = raw.filter(F.col("_corrupt_record").isNotNull())
good = raw.filter(F.col("_corrupt_record").isNull()).drop("_corrupt_record")

good.show()
bad.select("_corrupt_record").show(truncate=False)

bad.write.mode("overwrite").json(quarantine)

total = raw.count()
bad_count = bad.count()

def check_bad_ratio(total, bad_count, threshold=0.05):
    if total and bad_count / total > threshold:
        raise ValueError(f"too many bad rows: {bad_count}/{total}")

try:
    check_bad_ratio(total, bad_count)
except ValueError as exc:
    print(exc)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 14–21 | Defines a schema with `_corrupt_record` and reads bad rows instead of failing, keeping them in that column. |
| 24 | Splits out the malformed rows. |
| 25 | Keeps the valid rows and removes the helper column. |
| 30 | Stores the bad rows for inspection or reprocessing. |

## Sample input

```text
orders.csv
id,amount
1,10.5
2,not-a-number
```

## Expected output

```output
+---+------+
| id|amount|
+---+------+
|  1|  10.5|
+---+------+

+--------------------+
|     _corrupt_record|
+--------------------+
|       2,not-a-number|
+--------------------+

too many bad rows: 1/2
```

## Common mistakes

- **Catching every exception and continuing**: real bugs disappear.
- **Retrying a non-idempotent write**: duplicates appear.
- **Assuming a bad file fails at read time**: laziness delays the error.
- **Ignoring the bad-row rate**: a job that quietly drops 40% of data looks successful.
- **Trying to handle errors row by row in Python**: do it with Spark filters.
- **Not alerting**: a failed job that nobody sees is worse than a noisy one.

## Performance tips

- Use `badRecordsPath` or a quarantine DataFrame instead of try/except per row.
- Count bad rows once; avoid repeated full scans.
- Retry with backoff and only for transient errors.
- Make writes idempotent (overwrite a partition, merge on keys) before retrying.
- Fail fast on data-quality thresholds.

## Interview questions

1. Why do errors often appear only at an action?
2. Difference between `PERMISSIVE`, `DROPMALFORMED` and `FAILFAST`?
3. When is a retry safe?
4. How do you quarantine bad records?
5. Which errors are retryable and which are not?

## Practice exercises

```quiz
{
  "question": "Which read mode keeps malformed rows in a _corrupt_record column?",
  "options": ["FAILFAST", "DROPMALFORMED", "PERMISSIVE", "IGNORE"],
  "answer": 2,
  "explanation": "PERMISSIVE keeps unparseable rows and puts the raw text in the corrupt record column when the schema includes it."
}
```

```exercise
{
  "title": "Quarantine bad rows",
  "prompt": "Read orders with a schema that includes _corrupt_record, then write bad rows to a quarantine path.",
  "starter": "raw = spark.read.csv(path, ...)\nbad = raw.filter(...)\nbad.write...",
  "solution": "schema = \"id INT, amount DOUBLE, _corrupt_record STRING\"\nraw = spark.read.csv(path, header=True, schema=schema, mode=\"PERMISSIVE\", columnNameOfCorruptRecord=\"_corrupt_record\")\nbad = raw.filter(F.col(\"_corrupt_record\").isNotNull())\nbad.write.mode(\"overwrite\").json(quarantine)",
  "explanation": "The corrupt record column marks unparseable rows, which are written aside instead of failing the job."
}
```

## Summary

Handle errors by category: quarantine bad data, retry safe transient failures, and fail
loudly on real bugs. Use permissive reads with a corrupt-record column, validate
thresholds in Spark, and make writes idempotent before retrying.

See also [Error handling: bad parses and failing reads](../../cookbook.html#l-006) — to handle bad parses and failing reads gracefully.
