---
title: Project 5: SCD Type 2 Pipeline
summary: Keep full customer history with start and end dates, current flags, and idempotent reruns.
minutes: 45
level: Project
tags: [project, scd2, dimension, history]
---

## What is it?

An SCD Type 2 pipeline that keeps every customer version as a row with a validity period. Input snapshots have `customer_id`, `name`, `city` and `updated_at`. On a change, close the current row (`end_date = update time`, `is_current = false`) and insert a new row (`start_date = update time`, `end_date = null`, `is_current = true`). Insert new customers, leave unchanged ones alone, and keep reruns idempotent with a deterministic `version_id`.

## Example

Ada moves from Paris to Lyon on January 10. Orders before that date still report Paris and later orders report Lyon, because the dimension has two Ada rows with non-overlapping ranges selected by order date.

## How it works

1. Deduplicate incoming snapshots, keeping the newest update per customer.
2. Compare incoming rows with current rows, null-safely, to find changes.
3. Close each changed current row and insert new versions for changed and new customers.
4. Materialize, write and verify.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">C-1 Paris</span><span class="flow-arrow">start Jan 1 →</span><span class="flow-box">C-1 Paris</span><span class="flow-arrow">closed Jan 10 →</span><span class="flow-box">end Jan 10</span></div>
  <div class="flow-row"><span class="flow-box">C-1 Lyon</span><span class="flow-arrow">start Jan 10 →</span><span class="flow-box flow-box-accent">current, no end date</span></div>
  <figcaption>One current row per key; old versions stay for historical joins.</figcaption>
</figure>

## Code

```python
import os
import tempfile

from pyspark.sql import Window
from pyspark.sql import functions as F


def latest_updates(updates_raw):
    w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc())
    return (
        updates_raw.withColumn("updated_at", F.to_timestamp("updated_at"))
        .withColumn("rn", F.row_number().over(w))
        .filter("rn = 1")
        .drop("rn")
    )


def version_rows(updates):
    return updates.select(
        F.sha2(F.concat_ws("|", "customer_id", F.col("updated_at").cast("string")), 256).alias("version_id"),
        "customer_id", "name", "city",
        F.col("updated_at").alias("start_date"),
        F.lit(None).cast("timestamp").alias("end_date"),
        F.lit(True).alias("is_current"),
    )


def apply_scd2(spark, dimension_path, updates_raw):
    updates = latest_updates(updates_raw)

    if not os.path.exists(dimension_path):
        dim = version_rows(updates)
    else:
        dim = spark.read.parquet(dimension_path)
        current = dim.filter("is_current")

        changed = updates.join(
            current,
            (updates.customer_id == current.customer_id)
            & (~updates.name.eqNullSafe(current.name) | ~updates.city.eqNullSafe(current.city)),
            "inner",
        ).select(updates["*"])

        changed_keys = changed.select("customer_id", F.col("updated_at").alias("new_ts"))
        dim = (
            dim.join(changed_keys, "customer_id", "left")
            .withColumn(
                "end_date",
                F.when(F.col("is_current") & F.col("new_ts").isNotNull(), F.col("new_ts")).otherwise(F.col("end_date")),
            )
            .withColumn(
                "is_current",
                F.when(F.col("is_current") & F.col("new_ts").isNotNull(), F.lit(False)).otherwise(F.col("is_current")),
            )
            .drop("new_ts")
        )

        new_customers = updates.join(current.select("customer_id"), "customer_id", "left_anti")
        dim = dim.unionByName(version_rows(changed.unionByName(new_customers)))

    dim = dim.cache()
    dim.count()
    dim.write.mode("overwrite").parquet(dimension_path)
    dim.unpersist()
    return spark.read.parquet(dimension_path)


with tempfile.TemporaryDirectory() as tmp:
    dimension_path = os.path.join(tmp, "dim_customer")

    run_1 = spark.createDataFrame(
        [
            ("C-1", "Ada", "Paris", "2024-01-01 09:00:00"),
            ("C-2", "Grace", "London", "2024-01-01 09:00:00"),
        ],
        ["customer_id", "name", "city", "updated_at"],
    )
    first = apply_scd2(spark, dimension_path, run_1)
    print("after run 1:", first.count())

    run_2 = spark.createDataFrame(
        [
            ("C-1", "Ada", "Lyon", "2024-01-10 09:00:00"),
            ("C-2", "Grace", "London", "2024-01-10 09:00:00"),
            ("C-3", "Alan", "Rome", "2024-01-10 09:00:00"),
        ],
        ["customer_id", "name", "city", "updated_at"],
    )
    second = apply_scd2(spark, dimension_path, run_2)
    print("after run 2:", second.count())
    second.orderBy("customer_id", "start_date").select(
        "customer_id", "name", "city", "start_date", "end_date", "is_current"
    ).show()

    third = apply_scd2(spark, dimension_path, run_2)
    print("after rerun:", third.count())
```

| Line | What it does |
| --- | --- |
| 1-2, 4-5 | Imports path helpers, windows and functions. |
| 8-15 | `latest_updates` parses timestamps and keeps the newest incoming row per customer. |
| 18-25 | `version_rows` builds a new version row with a deterministic id, attributes, start date, null end date and current flag. |
| 28-29 | Main function: path plus incoming snapshot, cleaned first. |
| 31-35 | First run builds from incoming versions; later runs read the dimension and its current rows. |
| 37-42 | Joins updates to current rows, keeping only real changes with null-safe comparison. |
| 44 | Pairs each changed customer with its new timestamp. |
| 45-56 | Closes changed current rows by setting `end_date` and flipping `is_current` to false, keeping history untouched. |
| 58-59 | Finds customers not in the dimension and adds new versions for changed and new customers. |
| 61-65 | Caches and materializes the result, overwrites the path, releases the cache and returns a fresh read. |
| 68-69 | Creates a temporary directory and dimension path. |
| 71-79 | First snapshot with two customers. |
| 81-90 | Second snapshot with one change, one unchanged and one new customer. |
| 91-93 | Displays the history table. |
| 95-96 | Reruns the same snapshot and reports the unchanged count. |

Expected output:

```output
after run 1: 2
after run 2: 4
+-----------+-----+------+-------------------+-------------------+----------+
|customer_id| name|  city|         start_date|           end_date|is_current|
+-----------+-----+------+-------------------+-------------------+----------+
|        C-1|  Ada| Paris|2024-01-01 09:00:00|2024-01-10 09:00:00|     false|
|        C-1|  Ada|  Lyon|2024-01-10 09:00:00|               NULL|      true|
|        C-2|Grace|London|2024-01-01 09:00:00|               NULL|      true|
|        C-3| Alan|  Rome|2024-01-10 09:00:00|               NULL|      true|
+-----------+-----+------+-------------------+-------------------+----------+
after rerun: 4
```

## Common mistakes

- Closing every historical row instead of only the current one; filter `is_current` first.
- Using `!=` without null safety, so a null attribute never compares as changed.
- Forgetting new customers, which need an insert path.
- Reading and overwriting the same path lazily; materialize the DataFrame before writing.

## Practice

```quiz
{
  "question": "In an SCD Type 2 table, how do you keep history when a customer's city changes?",
  "options": ["Overwrite the city on the existing row", "Close the current row with an end date and insert a new current row", "Delete the customer and reload everything", "Store both cities in one column"],
  "answer": 1,
  "explanation": "Type 2 keeps every version: the old row gets an end date and is_current=false, and a new current row is inserted."
}
```

```exercise
{
  "title": "Select only current dimension rows",
  "prompt": "Given an SCD Type 2 customer table with is_current and effective_from columns, return the current row per customer.",
  "starter": "current = dim.filter(F.col('is_current') == True)",
  "solution": "current = dim.filter(F.col('is_current') == True)\ncurrent.show()",
  "explanation": "The is_current flag is the simplest way to read the latest version; history stays available for as-of queries."
}
```

Tests for the dimension logic (assuming `apply_scd2` lives in `scd2.py`):

```python
import pytest
from pyspark.sql import SparkSession

from scd2 import apply_scd2


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-scd2")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def test_scd2_closes_and_inserts(spark, tmp_path):
    dim_path = str(tmp_path / "dim")
    columns = ["customer_id", "name", "city", "updated_at"]

    run_1 = spark.createDataFrame(
        [("C-1", "Ada", "Paris", "2024-01-01 09:00:00")], columns
    )
    assert apply_scd2(spark, dim_path, run_1).count() == 1

    run_2 = spark.createDataFrame(
        [("C-1", "Ada", "Lyon", "2024-01-10 09:00:00")], columns
    )
    second = apply_scd2(spark, dim_path, run_2)
    assert second.count() == 2

    current = second.filter("is_current").first()
    assert current["city"] == "Lyon"
    old = second.filter("not is_current").first()
    assert old["end_date"] is not None

    third = apply_scd2(spark, dim_path, run_2)
    assert third.count() == 2
```

Run with `pytest -q`. Add a test for a new customer and one for a null attribute change.

## Summary

SCD Type 2 turns a mutable dimension into an append-only history: detect changes against current rows, close them, insert new versions and keep everything else. Idempotency depends on deterministic timestamps and keys plus careful deduplication.

See also [SCD Type 2: keep row history](../../cookbook.html#k-006) — to keep full row history in a type two dimension.
