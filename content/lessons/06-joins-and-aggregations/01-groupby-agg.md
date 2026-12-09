---
title: groupBy and agg
summary: Summarize rows by key with Spark's aggregation API.
minutes: 12
level: Beginner
tags: [pyspark, aggregation, groupby]
---

## What is it?

`groupBy(...)` groups rows that share the same key values. `agg(...)` applies aggregate functions to each group and returns one row per group.

```python
df.groupBy("department").agg(F.avg("salary"))
```

`groupBy` alone returns a `GroupedData` object, not a DataFrame. You finish it with `agg`, `count`, `sum`, `avg`, `min`, `max`, `pivot` and similar methods.

## Why do we need it?

Most analytics questions are "per something": revenue per status, average salary per department, orders per customer. Aggregation is how you collapse many rows into those answers. It is also the basis of dashboards, reports and interview questions.

## A simple real-world example

An orders table has one row per order. The team asks:

- how many orders per status?
- how much revenue per status?
- what is the average order value?

One `groupBy("status").agg(...)` answers all three.

## How it works

```diagram
{"name": "shuffle", "caption": "groupBy moves rows with the same key together before aggregating.", "alt": "Rows redistributed by key, then aggregated per group"}
```

1. Spark shuffles rows so that all rows with the same grouping key land in the same partition.
2. Each partition computes partial aggregates.
3. The partial results are combined into final per-key results.


Important details:

- Null keys form their own group.
- The result has one row per distinct key combination.
- Row order is not guaranteed; add `orderBy` if you need it.
- Filtering before grouping reduces the shuffle; filtering after grouping uses `having` in SQL.

## PySpark syntax

```python
from pyspark.sql import functions as F

df.groupBy("department").count()
df.groupBy("department").agg(F.sum("salary"), F.avg("salary"))
df.groupBy("department", "city").agg(F.count("*").alias("n"))
df.groupBy().agg(F.sum("salary"))            # global total
df.groupBy("department").agg({"salary": "avg"})   # dict form
```

The dict form is short but can only hold one function per column. Use expressions for full control.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
order_id | customer_id | amount | status
O-1      | 7           | 59.90  | paid
O-2      | 3           | 120.00 | paid
O-3      | 7           | 20.00  | new
O-4      | 9           | 45.50  | paid
```

## Expected output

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

- **Forgetting `agg`**: `groupBy` alone is not a DataFrame.
- **Selecting a column that is neither grouped nor aggregated**: you get an `AnalysisException`.
- **Using `count()` when you mean `count(column)`**: the first counts rows, the second skips nulls.
- **No aliases**: aggregate columns get generated names like `sum(amount)`.
- **Expecting sorted output**: Spark does not sort groups.
- **Repeating `groupBy` for each metric**: one `agg` computes many metrics in one shuffle.
- **Ignoring null keys**: they appear as a group with a null key.

## Performance tips

- Filter before grouping; fewer rows means a smaller shuffle.
- Select only the columns you aggregate.
- One `agg` call with many functions beats several separate actions.
- Watch high-cardinality keys: millions of groups are expensive.
- Enable AQE (default in Spark 4) so partial aggregates and shuffle partitions adapt.
- Skewed keys create one giant task; consider salting or splitting the key.

## Interview questions

1. What is the difference between `groupBy` and `agg`?
2. Do null keys appear in the result?
3. How does `count(*)` differ from `count(col)`?
4. Where would you put a filter: before or after `groupBy`?
5. How is `groupBy` executed across partitions?

## Practice exercises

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

`groupBy` splits rows by key and `agg` collapses each group into metrics. It costs a shuffle, so filter first and compute all metrics in one call. The result is unordered and has one row per key, including a null key group if nulls exist.

See also [Count rows per group](../../cookbook.html#d-001) — to count rows per group as a first aggregation.
