---
title: Project 5: SCD Type 2 Pipeline
summary: Keep full customer history with start and end dates, current flags, and idempotent reruns.
minutes: 45
level: Project
tags: [project, scd2, dimension, history]
---

## What is it?

A Slowly Changing Dimension (SCD) Type 2 pipeline. Instead of overwriting a customer's
attributes, it keeps every version as a row with a validity period.

**Requirements**

- Input: customer snapshots with `customer_id`, `name`, `city`, `updated_at`.
- Keep one row per customer version in a Parquet dimension table.
- When an attribute changes: close the current row and insert a new one.
- A closed row gets `end_date = update time` and `is_current = false`.
- A new row gets `start_date = update time`, `end_date = null`, `is_current = true`.
- New customers are inserted; unchanged customers are left alone.
- Rerunning the same snapshot must not add rows (idempotent).
- Each version gets a deterministic `version_id`.

## Why do we need it?

Business questions often need history: "What city was Ada in when she placed this order?"
If the dimension is overwritten (SCD Type 1), that information is gone. Type 2 preserves it,
so facts can be joined to the dimension version that was valid at the time. It is a standard
warehouse pattern and a very common interview project.

## A simple real-world example

Ada moves from Paris to Lyon on January 10. Orders before that date should still report
Paris; orders after it report Lyon. A Type 2 dimension has two Ada rows with non-overlapping
date ranges, and a fact join uses the order date to pick the right one.

## How it works

1. Deduplicate the incoming snapshot, keeping the newest update per customer.
2. Read the current dimension rows (`is_current = true`).
3. Compare incoming rows with current rows, null-safely, to find changed customers.
4. Close the current row for each changed customer.
5. Insert a new row for each changed customer.
6. Insert rows for customers that do not exist yet.
7. Materialize, write, and verify.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">C-1 Paris</span><span class="flow-arrow">start Jan 1 →</span><span class="flow-box">C-1 Paris</span><span class="flow-arrow">closed Jan 10 →</span><span class="flow-box">end Jan 10</span></div>
  <div class="flow-row"><span class="flow-box">C-1 Lyon</span><span class="flow-arrow">start Jan 10 →</span><span class="flow-box flow-box-accent">current, no end date</span></div>
  <figcaption>One current row per key; old versions stay for historical joins.</figcaption>
</figure>

## PySpark syntax

```python
df.filter("is_current")
df.withColumn("end_date", F.when(...).otherwise(F.col("end_date")))
df.join(other, cond, "inner").select(df["*"])
a.eqNullSafe(b)                      # null-safe comparison
df.withColumn("rn", F.row_number().over(w)).filter("rn = 1")
df.unionByName(other)
df.cache(); df.count(); df.unpersist()
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–5 | Imports path helpers, windows and functions. |
| 8–15 | Keeps the newest incoming row per customer. |
| 9 | Window per customer, newest update first. |
| 11 | Parses the timestamp string. |
| 12–14 | Numbers rows, keeps one, drops the helper. |
| 18–25 | Builds a new version row: deterministic id, attributes, start, end, flag. |
| 20 | Hashes customer and timestamp into a stable id. |
| 28 | Main function: path plus incoming snapshot. |
| 29 | Cleans the incoming rows. |
| 31–32 | First run: the dimension is just the incoming versions. |
| 34–35 | Later runs: read the dimension and its current rows. |
| 37–42 | Joins updates to current rows, keeping only real changes. |
| 40 | Null-safe comparison: a null city that becomes "Lyon" still counts. |
| 44 | Pairs each changed customer with its new timestamp. |
| 45–56 | Closes changed current rows and keeps history untouched. |
| 49 | `end_date` is set only on the current row. |
| 53 | The current flag flips to false for the closed row. |
| 58 | Finds customers that do not exist in the dimension yet. |
| 59 | Adds new versions for changed and brand-new customers. |
| 61–62 | Caches and materializes before overwriting the source path. |
| 63–65 | Writes, releases the cache and returns a fresh read. |
| 68–69 | Temporary directory and dimension path. |
| 71–79 | First snapshot: two customers, one dimension row each. |
| 81–90 | Second snapshot: one change, one unchanged, one new customer. |
| 91–93 | Displays the history table. |
| 95–96 | Reruns the same snapshot: still four rows. |

## Sample input

```text
Snapshot 1 (2024-01-01 09:00)
customer_id | name  | city  | updated_at
C-1         | Ada   | Paris | 2024-01-01 09:00:00
C-2         | Grace | London| 2024-01-01 09:00:00

Snapshot 2 (2024-01-10 09:00)
customer_id | name  | city  | updated_at
C-1         | Ada   | Lyon  | 2024-01-10 09:00:00
C-2         | Grace | London| 2024-01-10 09:00:00
C-3         | Alan  | Rome  | 2024-01-10 09:00:00
```

## Expected output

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

- **Closing every historical row instead of the current one.** Filter `is_current` first.
- **Using `!=` without null safety.** A null attribute never compares as changed.
- **Forgetting new customers.** They need an insert path, not just an update path.
- **Unbounded duplicate inserts.** Without deduplication and closed-row logic, reruns grow
  the table forever.
- **Using the processing time instead of the source update time.** History becomes wrong.
- **Reading and overwriting the same path lazily.** Materialize the DataFrame (cache or a
  staging path) before writing.
- **Assuming rows are unique per key.** Add a test: `count == countDistinct(customer_id, start_date)`.
- **Overlapping ranges.** A new start must equal the old end.

## Performance tips

- Compare only against current rows, not the full history.
- Partition the dimension by a stable key if it grows huge; the current filter is selective.
- Broadcast the incoming snapshot if it is small.
- Use a deterministic `version_id` so reruns produce the same keys.
- In production with Delta Lake or Iceberg, use `MERGE` instead of full overwrite.
- Compact the dimension table periodically; it accumulates small files.

## Interview questions

**1. SCD Type 1 vs Type 2?**

Type 1 overwrites the attribute and loses history. Type 2 adds a new row with validity dates and a current flag. Type 1 is simpler; Type 2 supports "as of" reporting.

**2. How do you detect a change?**

Compare the incoming row with the current row on the tracked attributes. Use null-safe equality (`eqNullSafe` or `<=>` in SQL) so nulls are handled correctly.

**3. What is a surrogate key and why do you need one?**

A warehouse-generated key for each version, independent of the business key. Facts reference it, so they point to the exact version. Here `version_id` is a deterministic hash.

**4. How do you query the dimension as of a date?**

`WHERE start_date <= d AND (end_date > d OR end_date IS NULL)`. This is why non-overlapping ranges matter.

**5. How do you make the pipeline idempotent?**

Only insert versions for real changes, close rows exactly once with deterministic timestamps, and overwrite (or merge on `version_id`). Rerunning the same snapshot changes nothing.

**6. What if a late update arrives for an old period?**

A pure append version model needs to split the affected range: close the covering version at the late timestamp, insert the late version, then reopen the remainder. This is where SCD2 gets hard, and interviewers like the question.

**7. How do you handle deletes?**

A soft delete with `is_deleted` or a tombstone version; the current row is closed with a delete flag. Do not physically remove history.

**8. Why union new and changed customers together?**

Both produce new version rows with the same schema. One `unionByName` keeps the code short and the write single-pass.

## Practice exercises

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

Run with `pytest -q`. Then add a test for a new customer and one for a null attribute change.

## Summary

SCD Type 2 turns a mutable dimension into an append-only history. The algorithm is always:
detect changes against the current rows, close them, insert new versions, and keep everything
else. Idempotency depends on deterministic timestamps and keys, plus careful deduplication.

See also [SCD Type 2: keep row history](../../cookbook.html#k-006) — to keep full row history in a type two dimension.
