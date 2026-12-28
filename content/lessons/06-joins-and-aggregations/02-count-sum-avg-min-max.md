---
title: count, sum, avg, min and max
summary: Know exactly what each aggregate function does with nulls and types.
minutes: 12
level: Beginner
tags: [pyspark, aggregation, statistics]
---

## What is it?

These are the core aggregate functions: `count("*")` counts rows, `count(col)` counts non-null values, `countDistinct(col)` counts distinct non-null values, and `sum`, `avg`, `min` and `max` summarize the non-null values of a column.

## Example

An HR table has four employees, one with no salary recorded. A report asks for the row count, how many salaries exist, the total, average, minimum and maximum. The null is skipped, so there are 4 rows but only 3 salaries and the average divides by 3, not 4.

## How it works

- In `select(...)` with no `groupBy`, the whole DataFrame is one group.
- In `groupBy(...).agg(...)`, each group is evaluated separately.
- `sum`, `avg`, `min`, `max` and `count(col)` ignore nulls.
- `sum` over a group where every value is null returns null.
- `avg` always returns a double.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000),
     (3, "Chen", "Engineering", 105000), (4, "Dara", None, None)],
    ["id", "name", "department", "salary"],
)
overall = employees.select(
    F.count("*").alias("rows"),
    F.count("salary").alias("salaries"),
    F.sum("salary").alias("total"),
    F.round(F.avg("salary"), 2).alias("average"),
    F.min("salary").alias("lowest"),
    F.max("salary").alias("highest"),
)
overall.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-7 | Creates four employees, one with null department and salary. |
| 8 | Starts a global aggregation with `select`. |
| 9 | Counts all rows: 4. |
| 10 | Counts non-null salaries: 3. |
| 11 | Sums salaries: 315000. |
| 12 | Averages salaries, rounds to 2 decimals. |
| 13 | Finds the smallest salary. |
| 14 | Finds the largest salary. |
| 15 | Closes the projection. |
| 16 | Shows the single result row. |

Expected output:

```output
+----+--------+------+--------+------+-------+
|rows|salaries| total| average|lowest|highest|
+----+--------+------+--------+------+-------+
|   4|       3|315000|105000.0| 90000| 120000|
+----+--------+------+--------+------+-------+
```

## Common mistakes

- **Using `count()` to mean "count of values".** It counts rows; use `count(col)`.
- **Expecting `sum` of all nulls to be 0.** It is null; wrap it with `F.coalesce(..., F.lit(0))`.
- **Assuming `avg` returns the input type.** It always returns a double.
- **Running separate actions for each metric.** One `select` or `agg` computes them together in one pass.

## Practice

```quiz
{
  "question": "amount has values [10, null, 20]. What is sum(amount) and what is count(amount)?",
  "options": ["30 and 2", "30 and 3", "null and 2", "null and 3"],
  "answer": 0,
  "explanation": "sum skips nulls, so 10 + 20 = 30. count(amount) counts non-null values: 2."
}
```

```exercise
{
  "title": "Transaction statistics",
  "prompt": "From transactions, compute the row count, total amount, average amount rounded to 2 decimals, and minimum and maximum amount.",
  "starter": "from pyspark.sql import functions as F\n\nresult = transactions.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = transactions.select(\n    F.count(\"*\").alias(\"n\"),\n    F.sum(\"amount\").alias(\"total\"),\n    F.round(F.avg(\"amount\"), 2).alias(\"average\"),\n    F.min(\"amount\").alias(\"min_amount\"),\n    F.max(\"amount\").alias(\"max_amount\"),\n)",
  "explanation": "One select with five aggregate expressions gives all metrics in a single pass."
}
```

## Summary

`count`, `sum`, `avg`, `min` and `max` collapse many values into one. Nulls are skipped, `count("*")` counts rows while `count(col)` counts values, and `avg` always returns a double.

See also [Sum, average, min and max](../../cookbook.html#d-002) — to combine sum and average with min and max per group.
