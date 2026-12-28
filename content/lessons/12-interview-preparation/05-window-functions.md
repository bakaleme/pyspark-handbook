---
title: Window Functions Interview Questions
summary: Ranking, running totals, frames, lag and lead, with the answers interviewers expect.
minutes: 27
level: Interview
tags: [interview, window-functions, pyspark]
---

## What is it?

Window function questions ask you to compute across related rows without losing the rows. Favorites: `row_number`, `rank`, `dense_rank`, `lag`/`lead`, running totals and moving averages, top N per group, latest record per key, month-over-month growth and deduplication.

## Example

A payroll team wants each employee's rank inside department, a stable row number for pagination and a running payroll total. All three come from one window over `department` ordered by salary, and ties matter.

## How it works

A window has three parts: `partitionBy` groups rows, `orderBy` orders within each group, `rowsBetween`/`rangeBetween` sets the frame. Without `orderBy` the frame is the whole partition; with it, the default `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW` includes ties.

```diagram
{"name": "partitions", "caption": "A window splits rows by key; the function runs independently inside each partition.", "alt": "Rows split into partitions by department, each partition processed separately"}
```

1. **Ranking and ties.** For `100, 100, 90`: `row_number` gives `1, 2, 3`, `rank` gives `1, 1, 3`, `dense_rank` gives `1, 1, 2`. Use `row_number` to deduplicate, `rank` for competition positions, `dense_rank` for no gaps. Add a tie-breaker such as `id` so `row_number` is deterministic.
2. **Frames and running totals.** `rowsBetween` counts physical rows (`(-2, 0)` is the current row and two before); `rangeBetween` works on values and includes ties. Running total: `partitionBy("customer_id").orderBy("order_date").rowsBetween(Window.unboundedPreceding, Window.currentRow)` with `F.sum("amount")`. Moving average: `rowsBetween(-2, 0)` with `F.avg("amount")`.
3. **Lag, lead, latest, top N.** `lag` gives the previous value, `lead` the next, over `partitionBy("id").orderBy("updated_at")`; pass a default with `F.lag("value", 1, 0)`. Latest per customer: `row_number` over `partitionBy("customer_id").orderBy(F.col("updated_at").desc())`, filter `rn = 1`, drop `rn`. Top 2 per category: `partitionBy("category").orderBy(F.col("revenue").desc())`, filter `rn <= 2`.
4. **Month-over-month growth.** Group by `F.date_format("order_date", "yyyy-MM")` with `sum("amount")`, order by month, `lag` revenue, then `round((revenue - prev) / prev * 100, 2)`.
5. **`WHERE`, `partitionBy`, consecutive days.** Windows run after `WHERE`, so filter them with `withColumn` then `filter` or a subquery. Omitting `partitionBy` sends all rows to one task. Consecutive login days: `row_number` per user ordered by `login_date`, subtract `rn` from the date with `date_sub`, then group by user and the result; days in a streak share the difference.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [
        (1, "Ada", "Eng", 120000),
        (2, "Grace", "Eng", 120000),
        (3, "Alan", "Eng", 100000),
        (4, "Edsger", "Data", 110000),
        (5, "Barbara", "Data", 95000),
    ],
    ["id", "name", "department", "salary"],
)

by_salary = Window.partitionBy("department").orderBy(F.col("salary").desc())
by_salary_id = Window.partitionBy("department").orderBy(F.col("salary").desc(), F.col("id"))

ranked = employees.select(
    "department", "name", "salary",
    F.dense_rank().over(by_salary).alias("dense_rank"),
    F.row_number().over(by_salary_id).alias("row_number"),
    F.sum("salary").over(by_salary_id.rowsBetween(Window.unboundedPreceding, Window.currentRow)).alias("running_total"),
)
ranked.orderBy("department", "dense_rank").show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports the window and function helpers. |
| 4-13 | Builds a small employee DataFrame. |
| 15 | Ranking window: ties share a rank because only salary is in the order. |
| 16 | Deterministic window: adds id as a tie-breaker for row numbers. |
| 18-23 | Adds three computed columns to each employee. |
| 20 | `dense_rank` gives 1, 1, 2 for the Eng salaries. |
| 21 | `row_number` always gives distinct numbers 1, 2, 3. |
| 22 | Running total with an explicit rows frame: each row adds itself to the previous rows. |
| 24 | Sorts the result for display. |

Expected output:

```output
+----------+-------+------+----------+----------+-------------+
|department|   name|salary|dense_rank|row_number|running_total|
+----------+-------+------+----------+----------+-------------+
|      Data| Edsger|110000|         1|         1|       110000|
|      Data|Barbara| 95000|         2|         2|       205000|
|       Eng|    Ada|120000|         1|         1|       120000|
|       Eng|  Grace|120000|         1|         2|       240000|
|       Eng|   Alan|100000|         2|         3|       340000|
+----------+-------+------+----------+----------+-------------+
```

## Common mistakes

- **Filtering a window column in the same `WHERE`.** Windows evaluate after `WHERE`; use `withColumn` then `filter` or a subquery.
- **Forgetting tie-breakers.** `row_number` over a non-unique order is non-deterministic.
- **Using `rank` for deduplication.** Ties keep several rows; `row_number` keeps one.
- **Confusing `rowsBetween` and `rangeBetween`.** `rows` counts physical rows; `range` works on values and includes ties. The default frame with `orderBy` also includes ties.

## Practice

```quiz
{
  "question": "Salaries are 100, 100, 90. What does DENSE_RANK() OVER (ORDER BY salary DESC) return?",
  "options": ["1, 2, 3", "1, 1, 2", "1, 1, 3", "3, 2, 1"],
  "answer": 1,
  "explanation": "DENSE_RANK shares a rank for ties and does not skip numbers: 1, 1, 2. RANK would give 1, 1, 3."
}
```

```exercise
{
  "title": "Top earner per department",
  "prompt": "Return one row per department: the employee with the highest salary. Break ties by the smallest id.",
  "starter": "w = Window.partitionBy(...).orderBy(...)\nresult = employees.withColumn(...).filter(...)",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\nw = Window.partitionBy(\"department\").orderBy(F.col(\"salary\").desc(), F.col(\"id\"))\nresult = employees.withColumn(\"rn\", F.row_number().over(w)).filter(F.col(\"rn\") == 1).drop(\"rn\")\nresult.show()",
  "explanation": "row_number with a deterministic order keeps exactly one row per department; rank would keep both people when salaries tie."
}
```

## Summary

Windows compute per group without collapsing rows. Remember partition, order and frame; choose the ranking function by tie behavior and filter window results in an outer step.

See also [Top 3 employees per department](../../cookbook.html#m-008) — to keep the top three employees per department.
