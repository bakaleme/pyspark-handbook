---
title: count, sum, avg, min and max
summary: Know exactly what each aggregate function does with nulls and types.
minutes: 12
level: Beginner
tags: [pyspark, aggregation, statistics]
---

## What is it?

The core aggregate functions:

| Function | Returns |
| --- | --- |
| `count("*")` | number of rows |
| `count(col)` | number of rows where `col` is not null |
| `countDistinct(col)` | number of distinct non-null values |
| `sum(col)` | total of non-null values |
| `avg(col)` | mean of non-null values (a double) |
| `min(col)` / `max(col)` | smallest/largest non-null value |

```python
F.count("*"), F.sum("amount"), F.round(F.avg("amount"), 2)
```

## Why do we need it?

"Total revenue", "average order value", "first and last date" are the questions every pipeline answers. Each function has edge cases: nulls are skipped, `sum` of nothing is null, `count(*)` and `count(col)` disagree, and integers sum to longs. Knowing them prevents wrong dashboards.

## A simple real-world example

An HR table has four employees, one with no salary recorded. A report asks for the row count, how many salaries exist, the total, average, minimum and maximum.

- rows: 4
- salaries: 3
- total: 315,000
- average: 105,000 (315,000 / 3, not / 4)
- min/max: 90,000 / 120,000

The null is skipped, which is exactly why the distinction matters.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">[120000, 90000, 105000, null]</span><span class="flow-arrow">→ count(*) →</span><span class="flow-box flow-box-accent">4</span></div>
  <div class="flow-row"><span class="flow-box">[120000, 90000, 105000, null]</span><span class="flow-arrow">→ count(salary) →</span><span class="flow-box flow-box-accent">3</span></div>
  <div class="flow-row"><span class="flow-box">[120000, 90000, 105000, null]</span><span class="flow-arrow">→ avg(salary) →</span><span class="flow-box flow-box-accent">105000.0</span></div>
  <figcaption>Nulls are invisible to most aggregates. Count rows and count values separately when it matters.</figcaption>
</figure>

Aggregates are expressions evaluated over a set of rows:

- In `select(...)` with no `groupBy`, the whole DataFrame is one group.
- In `groupBy(...).agg(...)`, each group is evaluated separately.
- Null inputs are ignored by `sum`, `avg`, `min`, `max` and `count(col)`.
- `sum` over a group where every value is null returns null.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.count("*")
F.count("salary")
F.countDistinct("customer_id")
F.sum("amount")
F.round(F.avg("amount"), 2)
F.min("order_date")
F.max("order_date")

# Global aggregate (no groupBy)
df.select(F.sum("amount").alias("total"))

# Per group
df.groupBy("status").agg(F.sum("amount").alias("total"))
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Sales       | 90000
3  | Chen | Engineering | 105000
4  | Dara | null        | null
```

## Expected output

```output
+----+--------+------+--------+------+-------+
|rows|salaries| total| average|lowest|highest|
+----+--------+------+--------+------+-------+
|   4|       3|315000|105000.0| 90000| 120000|
+----+--------+------+--------+------+-------+
```

## Common mistakes

- **Using `count()` to mean "count of values"**: it counts rows. Use `count(col)`.
- **Dividing by the row count instead of the non-null count**: `avg` already handles it.
- **Expecting `sum` of all nulls to be 0**: it is null. Wrap with `F.coalesce(..., F.lit(0))`.
- **Assuming `avg` returns the input type**: it always returns a double.
- **Comparing min/max of strings**: they use lexicographic order.
- **Running several separate actions for each metric**: one `agg` computes them together.
- **Forgetting that `countDistinct` ignores nulls.**

## Performance tips

- Compute all metrics in a single `agg` to share one scan and shuffle.
- Use `approx_count_distinct` when an estimate is acceptable; it is much cheaper.
- Filter before aggregating.
- `min`/`max` are cheap; `countDistinct` is not.
- Prefer aggregating in Spark over collecting rows and using Python.

## Interview questions

1. What is the difference between `count(*)`, `count(1)` and `count(col)`?
2. What does `avg` return for a group where every value is null?
3. What type does `sum` of an integer column return?
4. Does `countDistinct` count nulls?
5. How do you compute several metrics in one pass?

## Practice exercises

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

`count`, `sum`, `avg`, `min` and `max` collapse many values into one. Nulls are skipped, `count(*)` counts rows while `count(col)` counts values, and `avg` always returns a double. Compute all your metrics in one aggregation.

See also [Sum, average, min and max](../../cookbook.html#d-002) — to combine sum and average with min and max per group.
