---
title: groupBy and agg
summary: Summarize rows by key with Spark's aggregation API.
minutes: 12
level: Beginner
tags: [pyspark, aggregation, groupby]
---

## What is it?

`groupBy(...)` groups rows that share the same key values. `agg(...)` applies aggregate functions to each group and returns one row per group. `groupBy` alone returns a grouped object, not a DataFrame, so finish it with `agg` or a shorthand like `count`.

## Example

An orders table has one row per order. A team wants the order count, total revenue and average order value per status. One `groupBy("status").agg(...)` answers all three.

## How it works

```diagram
{"name": "shuffle", "caption": "groupBy moves rows with the same key together before aggregating.", "alt": "Rows redistributed by key, then aggregated per group"}
```

1. Spark shuffles rows so all rows with the same key land in the same partition.
2. Each partition computes partial aggregates.
3. Partial results are combined into one row per key.

- Null keys form their own group.
- Output order is not guaranteed; add `orderBy` if you need it.

## Code

Input: four orders with a status each.

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", 7, 59.90, "paid"), ("O-2", 3, 120.00, "paid"),
     ("O-3", 7, 20.00, "new"), ("O-4", 9, 45.50, "paid")],
    ["order_id", "customer_id", "amount", "status"],
)
summary = (
    orders
    .groupBy("status")
    .agg(
        F.count("*").alias("orders"),
        F.sum("amount").alias("revenue"),
        F.round(F.avg("amount"), 2).alias("avg_amount"),
    )
)
summary.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-7 | Creates four orders with a status each. |
| 8 | Opens the summary expression. |
| 9 | Starts from the orders DataFrame. |
| 10 | Groups rows by `status`. |
| 11 | Starts the aggregate list. |
| 12 | Counts rows per group and names it `orders`. |
| 13 | Sums the amounts and names it `revenue`. |
| 14 | Averages the amounts, rounds to 2 decimals and names it `avg_amount`. |
| 15 | Closes the aggregate list. |
| 16 | Closes the expression. |
| 17 | Shows the result. |

Expected output:

```output
+------+------+-------+----------+
|status|orders|revenue|avg_amount|
+------+------+-------+----------+
|   new|     1|   20.0|      20.0|
|  paid|     3|  225.4|     75.13|
+------+------+-------+----------+
```

Group order is not guaranteed; `new` may appear after `paid`.

## Common mistakes

- **Forgetting `agg`.** `groupBy` alone is not a DataFrame.
- **Selecting a column that is neither grouped nor aggregated.** Spark raises `AnalysisException`.
- **Using `count()` when you mean `count(column)`.** `count("*")` counts rows; `count(col)` skips nulls.
- **Expecting sorted rows.** Spark does not sort groups.

## Practice

```quiz
{
  "question": "How many rows does df.groupBy(\"status\").count() return for 4 rows with statuses paid, paid, new, paid?",
  "options": ["1", "2", "3", "4"],
  "answer": 1,
  "explanation": "One row per distinct status: new and paid. The count column holds 1 and 3."
}
```

```exercise
{
  "title": "Department salary report",
  "prompt": "Per department, compute the employee count and the average salary, then sort by average salary descending.",
  "starter": "from pyspark.sql import functions as F\n\nresult = employees.groupBy(\"department\").agg(",
  "solution": "from pyspark.sql import functions as F\n\nresult = (\n    employees\n    .groupBy(\"department\")\n    .agg(\n        F.count(\"*\").alias(\"n\"),\n        F.round(F.avg(\"salary\"), 2).alias(\"avg_salary\"),\n    )\n    .orderBy(F.col(\"avg_salary\").desc())\n)",
  "explanation": "One agg computes both metrics. orderBy after aggregation sorts the final groups."
}
```

## Summary

`groupBy` splits rows by key and `agg` collapses each group into metrics. It costs a shuffle, so filter first and compute all metrics in one call.

See also [Count rows per group](../../cookbook.html#d-001) — to count rows per group as a first aggregation.
