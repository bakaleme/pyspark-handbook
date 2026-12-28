---
title: SCD Type 1 and Type 2
summary: Keep a dimension current with Type 1 overwrites, or keep full history with Type 2 rows.
minutes: 18
level: Advanced
tags: [spark, production, scd, dimensions, history, windows]
video: scd-type1-type2
videoCaption: "Ada lives in London from 2024-01-01"
chapters:
  - { time: 0, label: "Ada lives in London from 2024-01-01" }
  - { time: 4, label: "On 2024-02-01 she moves to Paris" }
  - { time: 9, label: "Type 1 overwrites the old city in place" }
  - { time: 15, label: "History is lost" }
  - { time: 21, label: "Type 2 keeps history with valid dates" }
  - { time: 27, label: "Close row 1" }
  - { time: 34, label: "Insert row 2" }
  - { time: 40, label: "Each order joins to the city valid on its date" }
  - { time: 44, label: "Spark 4.3 Auto CDC" }
---

## What is it?

**Slowly Changing Dimensions (SCD)** describe how a dimension table handles changes. **Type 1** overwrites the old value and loses history; **Type 2** keeps every version as a row with validity dates and a current flag.

## Example

A customer dimension stores `name` and `city`. Ada moves from London to Paris on 2024-02-01. Type 1 replaces the London row, so January reports show Paris; Type 2 closes the London row and opens a Paris row, so January orders still join to London.

## How it works

- Type 1 is an upsert: keep the newest row per key with `row_number()` ordered by `updated_at`.
- Type 2 compares incoming rows to current active rows (`is_current`).
- Unchanged rows stay as they are.
- For changed or new keys, close the active row (`valid_to = updated_at`, `is_current = false`) and insert a new row (`valid_from = updated_at`, `valid_to = null`, `is_current = true`).
- Compare attributes with `eqNullSafe` so nulls are handled correctly.

Spark 4.3 can generate the history with Auto CDC in Spark Declarative Pipelines:

```sql
CREATE FLOW customer_history_cdc AS AUTO CDC INTO customer_history
FROM STREAM(customer_changes)
KEYS (customer_id)
SEQUENCE BY event_time
STORED AS SCD TYPE 2
TRACK HISTORY ON (name, city);
```

The Python API uses `stored_as_scd_type=2` and `track_history_column_list=["name", "city"]`, producing `__START_AT` and `__END_AT` columns. The target must be a DSv2 table with row-level operations (Iceberg in open-source Spark, Delta Lake on Databricks); plain Parquet does not qualify. Hand-written logic is still what interviews expect.

## Code

```python
from pyspark.sql import functions as F
from pyspark.sql.window import Window

empty_history = spark.createDataFrame(
    [], "customer_id INT, name STRING, city STRING, "
        "valid_from TIMESTAMP, valid_to TIMESTAMP, is_current BOOLEAN",
)

def apply_scd2(current, incoming):
    w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc())
    latest = incoming.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

    active = current.filter("is_current")
    joined = latest.alias("i").join(active.alias("c"), "customer_id", "left")

    changed = joined.filter(
        F.col("c.customer_id").isNull()
        | ~F.col("i.name").eqNullSafe(F.col("c.name"))
        | ~F.col("i.city").eqNullSafe(F.col("c.city"))
    )

    closed = (
        changed.filter(F.col("c.customer_id").isNotNull())
        .select(
            F.col("c.customer_id"),
            F.col("c.name"),
            F.col("c.city"),
            F.col("c.valid_from"),
            F.col("i.updated_at").alias("valid_to"),
            F.lit(False).alias("is_current"),
        )
    )

    opened = changed.select(
        F.col("i.customer_id"),
        F.col("i.name"),
        F.col("i.city"),
        F.col("i.updated_at").alias("valid_from"),
        F.lit(None).cast("timestamp").alias("valid_to"),
        F.lit(True).alias("is_current"),
    )

    closed_keys = closed.select("customer_id").distinct()
    unchanged = current.join(closed_keys, "customer_id", "left_anti")
    return unchanged.unionByName(closed).unionByName(opened)

first = spark.createDataFrame(
    [(1, "Ada", "London", "2024-01-01 00:00:00"),
     (2, "Grace", "NYC", "2024-01-01 00:00:00")],
    ["customer_id", "name", "city", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))

history = apply_scd2(empty_history, first)

update = spark.createDataFrame(
    [(1, "Ada", "Paris", "2024-02-01 00:00:00"),
     (2, "Grace", "NYC", "2024-02-01 00:00:00"),
     (3, "Linus", "Helsinki", "2024-02-01 00:00:00")],
    ["customer_id", "name", "city", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))

history = apply_scd2(history, update)
history.orderBy("customer_id", "valid_from").show(truncate=False)
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports functions and `Window`. |
| 4-7 | Creates an empty history table with the Type 2 schema. |
| 9-11 | Defines `apply_scd2` and deduplicates incoming to the latest row per key with `row_number()`. |
| 13-14 | Filters the current active rows and left-joins them to the latest incoming rows. |
| 16-20 | Marks new keys and rows whose name or city differs, treating nulls safely with `eqNullSafe`. |
| 22-32 | Builds the closed versions: existing rows get `valid_to` set to the update time and `is_current = false`. |
| 34-41 | Builds the opened versions: new rows start at the update time, `valid_to` null, `is_current = true`. |
| 43-45 | Anti-joins away every version of closed keys, then unions unchanged, closed and opened rows. |
| 47-51 | Loads the first batch. |
| 53 | Applies SCD2 to the empty history. |
| 55-60 | Loads an update batch with one move, one unchanged customer and one new customer. |
| 62-63 | Reapplies SCD2 and prints the history. |

Expected output:

```output
+-----------+-----+--------+-------------------+-------------------+----------+
|customer_id|name |city    |valid_from         |valid_to           |is_current|
+-----------+-----+--------+-------------------+-------------------+----------+
|          1|Ada  |London  |2024-01-01 00:00:00|2024-02-01 00:00:00|false     |
|          1|Ada  |Paris   |2024-02-01 00:00:00|null               |true      |
|          2|Grace|NYC     |2024-01-01 00:00:00|null               |true      |
|          3|Linus|Helsinki|2024-02-01 00:00:00|null               |true      |
+-----------+-----+--------+-------------------+-------------------+----------+
```

## Common mistakes

- Comparing attributes with `!=`, because nulls produce null instead of true. Use `eqNullSafe`.
- Closing a row without opening a new one, which leaves a gap in history.
- Filtering without `is_current`, so a key matches several versions.
- Pointing Auto CDC at plain Parquet; it needs a DSv2 catalog with row-level operations.

## Practice

```quiz
{
  "question": "Which columns are essential for a Type 2 dimension?",
  "options": ["Only the business key", "valid_from, valid_to and is_current", "A random id", "The fact amount"],
  "answer": 1,
  "explanation": "Validity dates and a current flag let facts join to the version that was active at their time."
}
```

```exercise
{
  "title": "Detect changed rows",
  "prompt": "From incoming and active joined on customer_id, keep new keys or rows where city differs, treating nulls safely.",
  "starter": "changed = joined.filter(...)",
  "solution": "changed = joined.filter(\n    F.col(\"c.customer_id\").isNull()\n    | ~F.col(\"i.city\").eqNullSafe(F.col(\"c.city\"))\n)",
  "explanation": "The null check catches new keys, and eqNullSafe compares cities even when one side is null."
}
```

## Summary

Type 1 overwrites a dimension row; Type 2 keeps versions with validity dates and a current flag by closing the old row and opening a new one. Deduplicate incoming, compare null-safely, and join facts on the valid range.

On Databricks, prefer Auto CDC: see [Spark Connect and Declarative Pipelines](../10-advanced-pyspark/spark-connect-and-declarative-pipelines.html) for the declared version.
