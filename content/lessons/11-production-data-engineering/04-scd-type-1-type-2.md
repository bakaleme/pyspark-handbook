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

**Slowly Changing Dimensions (SCD)** describe how a dimension table handles changes.

- **Type 1**: overwrite the old value. No history.
- **Type 2**: keep every version as a row with validity dates and a current flag.

```text
Type 1:  customer 1, city London  ──▶  customer 1, city Paris

Type 2:  customer 1, city London, valid_from=2024-01-01, valid_to=2024-02-01, current=false
         customer 1, city Paris,  valid_from=2024-02-01, valid_to=null,       current=true
```

## Why do we need it?

Dimensions change: a customer moves, a product is renamed, a price changes.

- Type 1 is enough when only the current value matters.
- Type 2 is needed when facts must be attributed to the value at the time: "which city
  was this order shipped from?" Joining a fact to a Type 2 dimension on the valid range
  answers that.

## A simple real-world example

A customer dimension has `name` and `city`. Ada moves from London to Paris on
2024-02-01.

With Type 1, the London row is replaced. Reports about January now show Paris, which is
wrong.

With Type 2, the London row is closed on 2024-02-01 and a new Paris row opens. January
orders still join to London.

## How it works

```text
incoming (latest per key)
       │
       ▼
join to current active rows
       │
       ├── unchanged ──▶ keep as is
       │
       └── changed / new
              ├── close the active row: valid_to = updated_at, current = false
              └── insert a new row: valid_from = updated_at, valid_to = null, current = true
```

Type 1 is a simple upsert:

```python
merged = current.unionByName(incoming, allowMissingColumns=True)
w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc())
scd1 = merged.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

Type 2 keeps all versions, so it needs the close-and-insert logic.

### Modern production pipelines: Spark 4.3 Auto CDC

The hand-written logic below is still the way to learn SCD Type 2 (and to answer
interview questions). But production pipelines in Spark 4.3 / Databricks Runtime 19
usually avoid hand-coded MERGE and close-and-open boilerplate with **Auto CDC** in
Spark Declarative Pipelines. SQL form:

```sql
CREATE FLOW customer_history_cdc AS AUTO CDC INTO customer_history
FROM STREAM(customer_changes)
KEYS (customer_id)
SEQUENCE BY event_time
STORED AS SCD TYPE 2
TRACK HISTORY ON (name, city);
```

The Python API expresses the same flow with `stored_as_scd_type=2` and
`track_history_column_list=["name", "city"]`, and generates the version columns
`__START_AT` and `__END_AT` for you.

Requirement: the target table must live in a DSv2 catalog supporting row-level
operations — Apache Iceberg in open-source Spark, or Delta Lake on Databricks.
Plain Parquet files do not support it.

## PySpark syntax

```python
from pyspark.sql import functions as F
from pyspark.sql.window import Window

w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc())
latest = incoming.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

active = current.filter("is_current")
joined = latest.alias("i").join(active.alias("c"), "customer_id", "left")
changed = joined.filter(
    F.col("c.customer_id").isNull()
    | ~F.col("i.name").eqNullSafe(F.col("c.name"))
    | ~F.col("i.city").eqNullSafe(F.col("c.city"))
)
```

## Commonly used code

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

## Line-by-line explanation

Lines refer to the "Commonly used code" block above.

| Line | What it does |
| --- | --- |
| 1–7 | Imports functions and `Window`, then creates an empty history table with the Type 2 schema. |
| 9–11 | Defines `apply_scd2`; deduplicates incoming to the latest row per key with `row_number()`. |
| 13–14 | Filters the current active rows and left-joins them to the latest incoming rows. |
| 16–20 | Marks new keys and rows whose name or city differs, treating nulls safely with `eqNullSafe`. |
| 22–32 | Builds the closed versions: existing rows get `valid_to` set to the update time and `is_current = false`. |
| 34–41 | Builds the opened versions: new rows start at the update time, `valid_to` null, `is_current = true`. |
| 43–45 | Anti-joins away every version of closed keys, then unions unchanged + closed + opened. |
| 47–53 | Loads the first batch and applies SCD2 to the empty history. |
| 55–63 | Loads an update batch (one move, one unchanged, one new customer), reapplies SCD2, and prints the history. |

## Sample input

```text
current history
customer_id | name  | city   | valid_from | valid_to | is_current
1           | Ada   | London | 2024-01-01 | null     | true
2           | Grace | NYC    | 2024-01-01 | null     | true

incoming
customer_id | name  | city     | updated_at
1           | Ada   | Paris    | 2024-02-01
2           | Grace | NYC      | 2024-02-01
3           | Linus | Helsinki | 2024-02-01
```

## Expected output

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

- **Comparing attributes with `!=`**: nulls produce null, not true. Use `eqNullSafe`.
- **Closing a row without opening a new one**: history has a gap.
- **Forgetting the `is_current` filter when joining**: a key matches several versions.
- **Using `updated_at` as `valid_from` for unchanged rows**: they move without reason.
- **Not deduplicating incoming**: two updates in one batch create two versions.
- **Overwriting the whole table without keeping history**: that is Type 1, not Type 2.
- **Joining facts on `customer_id` only**: facts must join on the valid range.
- **Pointing Auto CDC at plain Parquet**: Spark 4.3 Auto CDC needs a DSv2 catalog with
  row-level operations — Iceberg in open-source Spark, Delta Lake on Databricks.

## Performance tips

- Deduplicate incoming to one row per key before the join.
- Keep the active rows small: filter `is_current` early.
- Partition the history table by the dimension key or by load date.
- Use a table format with `MERGE` for large dimensions when available.
- For new pipelines, prefer Spark 4.3 Auto CDC (`STORED AS SCD TYPE 2`,
  `TRACK HISTORY ON`, `__START_AT`/`__END_AT`) over hand-coded close-and-open logic —
  same semantics, no boilerplate to get wrong.
- Join facts to Type 2 dimensions with `fact_date BETWEEN valid_from AND valid_to`.

## Interview questions

1. Difference between SCD Type 1 and Type 2?
2. How do you close an active row?
3. Why use `eqNullSafe` when comparing attributes?
4. How do facts join to a Type 2 dimension?
5. How would you implement SCD2 with a merge statement?
6. How does Spark 4.3 Auto CDC change this? In Spark Declarative Pipelines you declare
   `STORED AS SCD TYPE 2 TRACK HISTORY ON (name, city)` (Python:
   `stored_as_scd_type=2`, `track_history_column_list=[...]`) and the engine closes and
   opens versions itself, producing `__START_AT` and `__END_AT`. The target must be a
   DSv2 table with row-level operations — Iceberg in open-source Spark, Delta Lake on
   Databricks; plain Parquet does not qualify. Hand-written DataFrame logic (this
   lesson) is still what interviews expect you to understand.

## Practice exercises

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

Type 1 overwrites a dimension row. Type 2 keeps versions with validity dates and a
current flag: close the old row, open a new one, keep unchanged rows. Deduplicate
incoming, compare null-safely, and join facts on the valid range. On Databricks, prefer the declarative version: [Spark Connect and Declarative Pipelines](../10-advanced-pyspark/spark-connect-and-declarative-pipelines.html) covers Auto CDC SCD Type 2, so this close/open logic becomes a declared contract instead of hand-written merges.
