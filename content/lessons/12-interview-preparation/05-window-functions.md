---
title: Window Functions Interview Questions
summary: Ranking, running totals, frames, lag and lead, with the answers interviewers expect.
minutes: 27
level: Interview
tags: [interview, window-functions, pyspark]
---

## What is it?

Window function questions ask you to compute something across related rows without losing
the rows. The favorites are:

- `row_number`, `rank`, `dense_rank`
- `lag` and `lead`
- running totals and moving averages
- top N per group
- latest record per key
- month-over-month growth
- deduplication

## Why do we need it?

Almost every real analytics table needs "per group, ordered by time" logic: latest status,
second-highest salary, 7-day average, first page in each session. A self-join can do the same
work but is harder to read and often slower. Interviewers treat window functions as a core
skill for data engineers.

## A simple real-world example

A payroll team wants, for each employee: their rank inside the department, a stable row
number for pagination, and a running payroll total. All three come from one window over
`department` ordered by salary. The difference between `rank`, `dense_rank` and
`row_number` matters when two people earn the same salary.

## How it works

A window specification has three parts:

```text
Window.partitionBy(...)   -- rows are grouped; the function restarts per group
        .orderBy(...)     -- order inside each group
        .rowsBetween(...) -- which rows the function sees (the frame)
```

```diagram
{"name": "partitions", "caption": "A window splits rows by key; the function runs independently inside each partition.", "alt": "Rows split into partitions by department, each partition processed separately"}
```

Without `orderBy`, the default frame is the whole partition. With `orderBy`, the default is
`RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which includes ties.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("department").orderBy(F.col("salary").desc())
df.withColumn("rank", F.rank().over(w))
df.withColumn("prev", F.lag("salary").over(w))
df.withColumn("running", F.sum("salary").over(w.rowsBetween(Window.unboundedPreceding, Window.currentRow)))
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–2 | Imports the window and function helpers. |
| 4–13 | Builds a small employee DataFrame. |
| 15 | Ranking window: ties share a rank because only salary is in the order. |
| 16 | Deterministic window: adds id as a tie-breaker for row numbers. |
| 18–23 | Adds three computed columns to each employee. |
| 20 | `dense_rank` gives 1, 1, 2 for the Eng salaries. |
| 21 | `row_number` always gives distinct numbers 1, 2, 3. |
| 22 | Running total with an explicit rows frame: each row adds itself to the previous rows. |
| 24 | Sorts the result for display. |

## Sample input

```text
+---+-------+----------+------+
| id|   name|department|salary|
+---+-------+----------+------+
|  1|    Ada|       Eng|120000|
|  2|  Grace|       Eng|120000|
|  3|   Alan|       Eng|100000|
|  4| Edsger|      Data|110000|
|  5|Barbara|      Data| 95000|
+---+-------+----------+------+
```

## Expected output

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

- **Filtering a window column in the same `WHERE`.** Window functions are evaluated after
  `WHERE`. Use `withColumn` then `filter`, or a subquery.
- **Forgetting tie-breakers.** `row_number` over a non-unique order is non-deterministic.
- **Using `rank` for deduplication.** Ties keep several rows; `row_number` keeps one.
- **Confusing `rowsBetween` and `rangeBetween`.** `rows` counts physical rows; `range`
  works on value ranges, so ties are included.
- **Assuming the default frame.** With `orderBy`, it is a cumulative range frame.
- **Partitioning by a high-cardinality key.** Thousands of tiny partitions hurt.
- **Ordering the whole DataFrame inside the window by mistake.**

## Performance tips

- A window needs a shuffle by the partition key. Filter first.
- Reuse one `WindowSpec` for several columns.
- Prefer `row_number` over `rank` when you only need one row per group.
- Avoid windows over the entire DataFrame (`partitionBy` omitted) on big data: one task.
- For top N, filter after numbering; AQE cannot remove the window.
- Check `explain` for a single `Exchange` rather than several.

## Interview questions

**1. `row_number`, `rank` or `dense_rank`?**

For salaries `100, 100, 90`: `row_number` gives `1, 2, 3`, `rank` gives `1, 1, 3`, and
`dense_rank` gives `1, 1, 2`. Use `row_number` to deduplicate, `rank` for competition-style
positions, and `dense_rank` when you want no gaps.

**2. What is the default window frame?**

Without `orderBy`: the whole partition. With `orderBy`: `RANGE BETWEEN UNBOUNDED PRECEDING
AND CURRENT ROW`. That includes all rows tied with the current row, which is why running
totals can differ from a rows-based frame.

**3. `rowsBetween` vs `rangeBetween`?**

`rowsBetween` counts physical rows: `rowsBetween(-2, 0)` is the current row and the two
before it. `rangeBetween` works on values: `rangeBetween(-100, 0)` includes rows whose order
value is within 100 of the current value. Ties behave differently.

**4. How do you calculate a running total?**

```python
w = Window.partitionBy("customer_id").orderBy("order_date") \
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
df.withColumn("running", F.sum("amount").over(w))
```

Use a rows frame for one row at a time, or a range frame to include ties.

**5. How do you calculate a 3-row moving average?**

```python
w = Window.orderBy("order_date").rowsBetween(-2, 0)
df.withColumn("ma3", F.avg("amount").over(w))
```

**6. How do you get the previous and next value?**

```python
w = Window.partitionBy("id").orderBy("updated_at")
df.withColumn("prev", F.lag("value").over(w)) \
  .withColumn("next", F.lead("value").over(w))
```

The first `lag` and last `lead` are null; supply a default with `F.lag("value", 1, 0)`.

**7. How do you keep the latest record per customer?**

```python
w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc())
latest = df.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

**8. How do you get the top 2 products per category?**

```python
w = Window.partitionBy("category").orderBy(F.col("revenue").desc())
top2 = df.withColumn("rn", F.row_number().over(w)).filter("rn <= 2").drop("rn")
```

**9. How do you compute month-over-month growth?**

```python
monthly = df.groupBy(F.date_format("order_date", "yyyy-MM").alias("month")) \
    .agg(F.sum("amount").alias("revenue"))
w = Window.orderBy("month")
monthly.withColumn("prev", F.lag("revenue").over(w)) \
       .withColumn("growth", F.round((F.col("revenue") - F.col("prev")) / F.col("prev") * 100, 2))
```

**10. Why can't you use a window function in `WHERE`?**

SQL evaluates `WHERE` before the window step. The window result does not exist yet. Wrap the
query in a CTE or subquery, or use `withColumn` then `filter` in the DataFrame API.

**11. Can a window function have no `partitionBy`?**

Yes, but all rows are one partition, so they move to a single task. That is fine for small
data and dangerous for large data.

**12. How would you find consecutive login days?**

Number each user's days, subtract the number from the date, and group by the result. Days in
one streak share the same difference:

```python
w = Window.partitionBy("user_id").orderBy("login_date")
df.withColumn("rn", F.row_number().over(w)) \
  .withColumn("grp", F.date_sub("login_date", F.col("rn").cast("int"))) \
  .groupBy("user_id", "grp").count()
```

## Practice exercises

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

Windows compute per group without collapsing rows. Remember the three parts: partition,
order, frame. Choose the ranking function by tie behavior, add a tie-breaker for determinism,
and always filter window results in an outer step.

See also [Top 3 employees per department](../../cookbook.html#m-008) — to keep the top three employees per department.
