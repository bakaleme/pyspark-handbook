---
title: "Project 1: CSV to Parquet ETL"
summary: Build an idempotent pipeline that validates raw CSV orders and writes partitioned Parquet.
minutes: 35
level: Project
tags: [project, etl, parquet, csv]
---

## What is it?

A small, complete ETL job that reads raw orders from CSV with an explicit schema, cleans invalid rows, deduplicates by `order_id`, adds an `order_month` column, and writes Parquet partitioned by `status` with overwrite so reruns are safe.

**Requirements**

- Read CSV with an explicit schema, not inference.
- Drop rows with a null `order_id`, `customer_id`, `amount` or `order_date`.
- Keep one row per `order_id` and add an `order_month` column.
- Write Parquet partitioned by `status`, overwriting the previous run.
- Read the result back and report row count and revenue.

## Example

An e-commerce export drops a new `orders.csv` every night, and analytics wants a clean `orders_parquet` table partitioned by status so a query for paid orders reads only the paid files. The nightly job overwrites its output so a partial failed run is replaced, not appended to.

## How it works

1. Define the expected schema and read the CSV with it.
2. Drop invalid rows, deduplicate by `order_id` and derive `order_month`.
3. Write Parquet with `mode("overwrite")` partitioned by `status`, which makes reruns idempotent because the output directory is replaced, not appended to.
4. Read the output back and verify counts and revenue.

```diagram
{"name": "etl-pipeline", "caption": "Extract raw CSV, transform and validate, then load partitioned Parquet.", "alt": "CSV source flowing through extract, transform and load into Parquet"}
```

## Code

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

| Line | What it does |
| --- | --- |
| 1-2, 4-5 | Imports file helpers and Spark functions and types. |
| 8 | Defines the reusable ETL function with paths as arguments. |
| 9-15 | Declares the expected schema explicitly. |
| 17-18 | Reads the CSV with the header and schema and counts raw rows so data loss is visible. |
| 20-24 | Drops rows missing a required field, keeps one row per order id and derives `order_month`. |
| 25 | Prints the cleaned count. |
| 27 | Overwrites partitioned Parquet output, making the job idempotent. |
| 29-32 | Reads the output back and reports count and revenue. |
| 35-37 | Creates a temporary directory and two paths inside it. |
| 38-46 | Writes the sample CSV with a null amount and a duplicate. |
| 47-48 | Runs the ETL and displays the cleaned rows. |

Expected output:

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

- Letting Spark infer the schema; one bad file can turn `amount` into a string.
- Using `na.drop()` with no arguments, which drops rows with any null including optional columns.
- Appending instead of overwriting, so a rerun doubles the data.
- Partitioning by a high-cardinality column, which creates thousands of tiny directories.

## Practice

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

Tests for the same logic (assuming `run_etl` lives in `etl.py`):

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

This project covers the daily shape of ingestion work: explicit schema, cleaning, deduplication, partitioned write and verification. The idempotent overwrite is the detail that makes it safe to rerun, and the next project combines several sources.

See also [Write and read Parquet](../../cookbook.html#i-004) — to write and read Parquet files.
