---
title: "Project 1: CSV to Parquet ETL"
summary: Build an idempotent pipeline that validates raw CSV orders and writes partitioned Parquet.
minutes: 35
level: Project
tags: [project, etl, parquet, csv]
---

## What is it?

A small but complete ETL job. It reads raw orders from CSV, applies an explicit schema,
cleans invalid rows, deduplicates, and writes Parquet partitioned by status.

**Requirements**

- Read CSV with an explicit schema (no inference surprises).
- Drop rows with a null `order_id`, `customer_id`, `amount` or `order_date`.
- Keep one row per `order_id`.
- Add an `order_month` column.
- Write Parquet partitioned by `status`, overwriting the previous run.
- Read the result back and report row count and revenue.

## Why do we need it?

CSV is easy to produce and easy to corrupt: strings instead of numbers, empty amounts,
duplicate exports. Parquet is smaller, typed and columnar, which makes downstream Spark jobs
much faster. Almost every ingestion pipeline starts with a conversion step like this one.
Doing it idempotently means a rerun after a failure produces the same result, not duplicates.

## A simple real-world example

An e-commerce export drops a new `orders.csv` every night. Analytics wants a clean
`orders_parquet` table partitioned by status so a query for paid orders reads only the paid
files. The nightly job must be safe to rerun: if it fails halfway, tomorrow's run overwrites
the partial output instead of appending garbage.

## How it works

1. Define the expected schema.
2. Read the CSV with that schema.
3. Remove invalid rows and duplicate order ids.
4. Derive a month column.
5. Write partitioned Parquet with `overwrite`.
6. Read the output back and verify counts.

```diagram
{"name": "etl-pipeline", "caption": "Extract raw CSV, transform and validate, then load partitioned Parquet.", "alt": "CSV source flowing through extract, transform and load into Parquet"}
```

The `overwrite` write mode makes the job idempotent: the output directory is replaced, not
appended to.

## PySpark syntax

```python
spark.read.csv(path, header=True, schema=schema)
df.dropna(subset=["amount"])
df.dropDuplicates(["order_id"])
df.withColumn("order_month", F.date_format("order_date", "yyyy-MM"))
df.write.mode("overwrite").partitionBy("status").parquet(path)
```

## Commonly used code

```python
import os
import tempfile

from pyspark.sql import functions as F
from pyspark.sql import types as T


def run_etl(spark, raw_path, output_path):
    schema = T.StructType([
        T.StructField("order_id", T.IntegerType()),
        T.StructField("customer_id", T.StringType()),
        T.StructField("amount", T.DoubleType()),
        T.StructField("status", T.StringType()),
        T.StructField("order_date", T.DateType()),
    ])

    raw = spark.read.csv(raw_path, header=True, schema=schema)
    print("rows read:", raw.count())

    cleaned = (
        raw.dropna(subset=["order_id", "customer_id", "amount", "order_date"])
        .dropDuplicates(["order_id"])
        .withColumn("order_month", F.date_format("order_date", "yyyy-MM"))
    )
    print("rows after cleaning:", cleaned.count())

    cleaned.write.mode("overwrite").partitionBy("status").parquet(output_path)

    written = spark.read.parquet(output_path)
    print("rows written:", written.count())
    print("total revenue:", written.agg(F.sum("amount")).first()[0])
    return written


with tempfile.TemporaryDirectory() as tmp:
    raw_path = os.path.join(tmp, "orders.csv")
    output_path = os.path.join(tmp, "orders_parquet")
    with open(raw_path, "w") as handle:
        handle.write(
            "order_id,customer_id,amount,status,order_date\n"
            "1,C-1,120.50,paid,2024-01-05\n"
            "2,C-2,80.00,pending,2024-01-06\n"
            "3,C-1,,paid,2024-01-07\n"
            "1,C-1,120.50,paid,2024-01-05\n"
            "4,C-3,45.25,cancelled,2024-02-01\n"
        )
    result = run_etl(spark, raw_path, output_path)
    result.orderBy("order_id").show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–5 | Imports file helpers and Spark functions/types. |
| 8 | Defines the reusable ETL function; paths are arguments, not globals. |
| 9–15 | Declares the expected schema explicitly. |
| 17 | Reads the CSV with the header and the schema. |
| 18 | Counts raw rows so data loss is visible. |
| 20–24 | Cleaning chain: drop nulls, deduplicate, derive the month. |
| 21 | Removes rows missing a required field. |
| 22 | Keeps one row per order id. |
| 23 | Formats the date as `yyyy-MM`. |
| 25 | Prints the cleaned count. |
| 27 | Overwrites partitioned Parquet output: idempotent. |
| 29–32 | Reads the output back and reports count and revenue. |
| 35–37 | Creates a temporary directory and two paths inside it. |
| 38–46 | Writes the sample CSV, including a null amount and a duplicate. |
| 47 | Runs the ETL. |
| 48 | Displays the cleaned rows for inspection. |

## Sample input

```csv
order_id,customer_id,amount,status,order_date
1,C-1,120.50,paid,2024-01-05
2,C-2,80.00,pending,2024-01-06
3,C-1,,paid,2024-01-07
1,C-1,120.50,paid,2024-01-05
4,C-3,45.25,cancelled,2024-02-01
```

## Expected output

```output
rows read: 5
rows after cleaning: 3
rows written: 3
total revenue: 245.75
+--------+-----------+------+----------+-----------+---------+
|order_id|customer_id|amount|order_date|order_month|   status|
+--------+-----------+------+----------+-----------+---------+
|       1|        C-1| 120.5|2024-01-05|    2024-01|     paid|
|       2|        C-2|  80.0|2024-01-06|    2024-01|  pending|
|       4|        C-3| 45.25|2024-02-01|    2024-02|cancelled|
+--------+-----------+------+----------+-----------+---------+
```

## Common mistakes

- **Letting Spark infer the schema.** A single bad file can turn `amount` into a string.
- **Using `na.drop()` with no arguments.** It drops rows with any null, including optional columns.
- **Deduplicating without a rule.** `dropDuplicates` keeps an arbitrary row; sort first if the newest matters.
- **Appending instead of overwriting.** A rerun doubles the data.
- **Partitioning by a high-cardinality column.** Thousands of tiny directories.
- **Not reading the output back.** A write can succeed and still produce the wrong shape.

## Performance tips

- Prefer Parquet for downstream reads: column pruning and predicate pushdown.
- Select only the columns you need before writing.
- Avoid `coalesce(1)` on large data; it serializes the write.
- Partition by low-cardinality columns used in filters (`status`, `order_month`).
- Compact small files if the source produces many partitions.
- Cache nothing in this short pipeline; the write ends it.

## Interview questions

**1. Why specify a schema instead of inferring it?**

Inference reads the data twice, can guess a different type per file, and silently turns numeric columns into strings when one bad value appears. An explicit schema is faster and fails clearly.

**2. Why is `mode("overwrite")` important here?**

It makes the job idempotent. A rerun replaces the output instead of appending duplicates, so the result depends only on the input.

**3. What happens to the null amount row?**

`dropna(subset=[...])` removes it because `amount` is required. If you wanted to keep it, you would fill with a default and flag it instead.

**4. How would you quarantine bad rows instead of dropping them?**

Add a validation column with a reason, split into good and bad, write the bad rows to a quarantine path, and continue with the good ones.

**5. Why partition by status?**

Queries that filter on status read only the matching directories. It is a good choice only because status has few distinct values.

**6. How would you make this incremental?**

Keep a high-water mark of processed files or dates, read only new input, and merge into the target instead of overwriting everything.

## Practice exercises

```quiz
{
  "question": "Why does this project write with mode overwrite into the same output path on every run?",
  "options": ["Because append is not supported for Parquet", "To make the pipeline idempotent: rerunning produces the same final table", "Because overwrite is always faster", "To avoid creating a schema"],
  "answer": 1,
  "explanation": "Rebuilding the same output from the same input means a failed or repeated run cannot create duplicate rows."
}
```

```exercise
{
  "title": "Add a data quality gate",
  "prompt": "Before writing, fail the run if any order has a negative amount. Raise a ValueError listing the offending order ids.",
  "starter": "bad = clean.filter(F.col('amount') < 0)\nif bad.limit(1).count() > 0:\n    ...",
  "solution": "bad = clean.filter(F.col('amount') < 0)\nif bad.limit(1).count() > 0:\n    ids = [row.order_id for row in bad.select('order_id').collect()]\n    raise ValueError(f'Negative amounts for orders: {ids}')",
  "explanation": "limit(1).count() checks for existence without collecting the whole dataset; only the small list of bad ids reaches the driver."
}
```


A pytest file for the same logic. It assumes `run_etl` lives in `etl.py`.

```python
import os

import pytest
from pyspark.sql import SparkSession, functions as F

from etl import run_etl


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-csv-parquet")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def test_etl_cleans_and_partitions(spark, tmp_path):
    raw = tmp_path / "orders.csv"
    raw.write_text(
        "order_id,customer_id,amount,status,order_date\n"
        "1,C-1,120.50,paid,2024-01-05\n"
        "2,C-2,80.00,pending,2024-01-06\n"
        "3,C-1,,paid,2024-01-07\n"
        "1,C-1,120.50,paid,2024-01-05\n"
    )
    out = tmp_path / "out"

    result = run_etl(spark, str(raw), str(out))

    assert result.count() == 2
    assert result.agg(F.sum("amount")).first()[0] == pytest.approx(200.5)
    partitions = sorted(name for name in os.listdir(str(out)) if name.startswith("status="))
    assert partitions == ["status=paid", "status=pending"]


def test_etl_is_idempotent(spark, tmp_path):
    raw = tmp_path / "orders.csv"
    raw.write_text(
        "order_id,customer_id,amount,status,order_date\n"
        "1,C-1,10.0,paid,2024-01-05\n"
    )
    out = tmp_path / "out"

    run_etl(spark, str(raw), str(out))
    second = run_etl(spark, str(raw), str(out))

    assert second.count() == 1
```

Run with `pytest -q` from the project directory. Extend it with a case for a malformed date.

## Summary

This project covers the daily shape of ingestion work: explicit schema, cleaning, deduplication, partitioned write, and verification. The idempotent overwrite is the detail that makes it safe to rerun. In the next project you will combine several sources instead of one.

See also [Write and read Parquet](../../cookbook.html#i-004) — to write and read Parquet files.
