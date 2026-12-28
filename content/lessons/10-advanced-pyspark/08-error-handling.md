---
title: Error Handling
summary: Capture bad records, catch failures at the right place, and retry only safe work.
minutes: 15
level: Advanced
tags: [spark, advanced, error-handling, data-quality, quarantine, retries]
---

## What is it?

Error handling in Spark means deciding what happens when data is malformed or a job fails: bad rows can be kept, dropped or quarantined; exceptions can be caught and retried; failed jobs can restart from a checkpoint.

## Example

A nightly job reads partner CSVs. Some rows have text in the amount column, some files are missing, and S3 occasionally times out. The job reads with `PERMISSIVE` mode and a `_corrupt_record` column, writes bad rows to a quarantine folder, retries transient read failures, and fails loudly if more than 5% of rows are bad.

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

- Spark is lazy: many errors appear only when an action runs. Parse errors happen at read time; logic and resource errors happen at actions.
- `PERMISSIVE` keeps bad rows (with `_corrupt_record`), `DROPMALFORMED` drops them, `FAILFAST` raises.
- `badRecordsPath` writes malformed records to files for later inspection.
- In Spark 4 ANSI mode (default on), a bad `cast` throws instead of returning null; use `try_cast` and `try_to_date` for dirty data.
- Retries are only safe when the write is idempotent.
- Spark 4.3 can optionally include local variables in Python UDF tracebacks (`SPARK-57271`).

## Code

The input is a small CSV with one good row and one malformed row.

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

| Line | What it does |
| --- | --- |
| 1-3 | Imports `os`, `tempfile` and the functions module as `F`. |
| 5-7 | Creates temporary paths for the CSV file and quarantine output. |
| 9-12 | Writes a small CSV with one good row and one malformed row. |
| 14-22 | Defines a schema with `_corrupt_record`, reads bad rows instead of failing, and caches the raw result. |
| 24-25 | Splits out malformed rows and valid rows, dropping the helper column from the valid rows. |
| 27-28 | Shows both groups. |
| 30 | Stores the bad rows for inspection or reprocessing. |
| 32-33 | Counts total and bad rows once. |
| 35-37 | Defines a quality check that fails when more than 5% of rows are bad. |
| 39-42 | Runs the check and prints the error message. |

Expected output:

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
- **Ignoring the bad-row rate**: a job that quietly drops 40% of data looks successful.
- **Assuming a bad file fails at read time**: laziness delays the error.

## Practice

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

Handle errors by category: quarantine bad data, retry safe transient failures, and fail loudly on real bugs. Use permissive reads with a corrupt-record column, validate thresholds in Spark, and make writes idempotent before retrying.

See also [Error handling: bad parses and failing reads](../../cookbook.html#l-006).
