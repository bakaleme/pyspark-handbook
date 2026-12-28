---
title: Predicate Pushdown
summary: Let the data source apply your filters, so Spark reads less data from disk.
minutes: 14
level: Intermediate
tags: [spark, performance, predicate-pushdown, parquet, filters]
video: predicate-pushdown
videoCaption: "A query asks for one day of sales, stored ac…"
chapters:
  - { time: 0, label: "A query asks for one day of sales, stored ac…" }
  - { time: 6, label: "Without pushdown, Spark opens every file and…" }
  - { time: 12, label: "Predicate pushdown moves the filter down int…" }
  - { time: 18, label: "Delta keeps min and max values for every col…" }
  - { time: 25, label: "Files whose range cannot match are skipped w…" }
  - { time: 31, label: "Only file 6 can contain day 09, so only file…" }
  - { time: 36, label: "The same idea on partitioned tables is calle…" }
  - { time: 40, label: "Push filters down. Prune files. Read less data" }
---

## What is it?

**Predicate pushdown** moves a filter from above a scan into the scan itself. The data
source then skips rows, row groups or files that cannot match.

```python
df = spark.read.parquet(path)
df.filter(F.col("amount") > 1000)
```

The filter ends up inside the Parquet scan instead of after it.

## Why do we need it?

Without pushdown, Spark reads every row, then throws most of them away. With pushdown,
the source reads only the rows, blocks or files that can match.

For a 1 TB table and a filter that keeps 1% of the rows, that is a 100x reduction in
I/O, memory and CPU.

## A simple real-world example

A payments table has 500 columns and 2 TB of Parquet. An analyst asks for paid orders
above 1,000 in January. Parquet stores min/max statistics per row group and each column
separately. Spark reads only the `amount`, `status` and `order_date` columns, skips row
groups whose `amount` max is below 1,000, and skips days outside January.

## How it works

```text
without pushdown                 with pushdown
  Filter                             Scan parquet
     │                               PushedFilters: [amount > 1000]
  Scan parquet                         │
     │          reads everything       ▼
     ▼                              Filter (only for rows the
   rows                             source could not check)
```

- Catalyst pushes filter expressions into the scan node.
- Parquet and ORC use column statistics (min/max, null counts) to skip row groups.
- Partition filters prune whole directories.
- JDBC sources push the `WHERE` clause to the database.
- CSV and JSON have no row statistics. Only partition-level filters help.
- The `explain()` plan shows `PushedFilters` and `PartitionFilters`.
- Spark 4.3 pushes `variant_get` predicates and struct-equality field predicates
  to DSv2 sources, and can push `TIME` predicates too.

## PySpark syntax

```python
df = spark.read.parquet(path)
df.filter(F.col("amount") > 1000)
df.where("status = 'paid'")

spark.conf.set("spark.sql.parquet.filterPushdown", "true")  # default
```

## Commonly used code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "payments")

df = spark.createDataFrame(
    [(1, 500.0, "paid"), (2, 1500.0, "paid"), (3, 2000.0, "pending")],
    ["id", "amount", "status"],
)
df.write.mode("overwrite").parquet(path)

payments = spark.read.parquet(path)
filtered = payments.filter((F.col("amount") > 1000) & (F.col("status") == "paid"))
filtered.explain()
filtered.show()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 12 | Writes the sample data as Parquet, which stores statistics. |
| 14 | Reads the Parquet folder. |
| 15 | Applies two simple predicates that the source understands. |
| 16 | Prints the plan, where `PushedFilters` shows what the source will apply. |

## Sample input

```text
id | amount | status
1  | 500.0  | paid
2  | 1500.0 | paid
3  | 2000.0 | pending
```

## Expected output

```output
+---+------+------+
| id|amount|status|
+---+------+------+
|  2|1500.0|  paid|
+---+------+------+

== Physical Plan ==
... Scan parquet ...
    PushedFilters: [IsNotNull(amount), GreaterThan(amount, 1000.0),
                     IsNotNull(status), EqualTo(status, paid)]
```

## Common mistakes

- **Wrapping the column in a function**: `filter(year(order_date) == 2024)` cannot be
  pushed. Filter on the raw range instead.
- **Casting before filtering**: `filter(col("id").cast("int") > 5)` hides the raw column.
- **Filtering with a Python UDF**: the source cannot evaluate it.
- **Expecting row-level pushdown on CSV**: only partition filters help there.
- **Caching before filtering**: the cache stores everything; pushdown is lost.
- **Filtering after a big join**: push the filter into each input first.

## Performance tips

- Filter early, on raw columns, with simple comparisons (`=`, `>`, `<`, `IN`, `IS NULL`).
- Store data as Parquet or ORC so statistics exist.
- Combine with partitioning on the columns you filter most.
- Check `explain()` for `PushedFilters` and `PartitionFilters`.
- For JDBC, keep filters simple so the database receives a clean `WHERE`.

## Interview questions

1. What is predicate pushdown?
2. Which formats support row-level pushdown and why?
3. Why does `year(order_date) = 2024` prevent pushdown?
4. How can you tell from the explain plan that a filter was pushed?
5. How is pushdown different from partition pruning?

## Practice exercises

```quiz
{
  "question": "Which filter can be pushed into a Parquet scan?",
  "options": ["year(order_date) == 2024", "amount > 1000", "python_udf(status)", "id.cast('int') > 5"],
  "answer": 1,
  "explanation": "A direct comparison on a raw column can be evaluated by the source using column statistics."
}
```

```exercise
{
  "title": "Rewrite a filter for pushdown",
  "prompt": "Rewrite filter(year(order_date) == 2024) so the source can push it.",
  "starter": "bad = df.filter(year(col(\"order_date\")) == 2024)",
  "solution": "good = df.filter((F.col(\"order_date\") >= \"2024-01-01\") & (F.col(\"order_date\") < \"2025-01-01\"))",
  "explanation": "A range on the raw column can be pushed; a function call on the column cannot."
}
```

## Summary

Predicate pushdown lets the data source apply filters and skip data. Keep filters on raw
columns, use Parquet or ORC, and confirm with `PushedFilters` in the explain plan.

See also [Check predicate pushdown](../../cookbook.html#j-008) — to verify pushdown in a query plan.
