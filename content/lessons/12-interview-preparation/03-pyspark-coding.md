---
title: PySpark Coding Questions
summary: "Live-coding patterns for PySpark interviews: dedupe, rank, join and aggregate."
minutes: 28
level: Interview
tags: [interview, pyspark, coding]
---

## What is it?

A PySpark coding interview is a live problem-solving round: one DataFrame, one business question, 20–40 minutes. Usual problems: dedupe keeping the latest, second-highest salary, top N per group, running totals, customers without orders, month-over-month growth, and records in one DataFrame but not another.

## Example

A CDC feed sends several versions of each customer record. The analyst wants the latest version per customer plus lifetime spend, so you need a `row_number` window and a grouped aggregate.

## How it works

Use a repeatable four-step method: clarify, transform, verify, explain.

1. **Clarify, transform, verify, explain.** State column names, key uniqueness, what "latest" means and tie-breakers. Write the smallest chain of Spark expressions. Run `show()` and `count()` on a few rows. Mention shuffle, pruning and why the window partition is right.
2. **Dedupe and second-highest salary.** `dropDuplicates(["order_id"])` keeps an arbitrary row; when "newest" matters use `row_number` over `Window.partitionBy("order_id").orderBy(F.col("updated_at").desc())`, filter 1 and drop `rn`. Second-highest salary: distinct salaries descending, `limit(2).tail(1)` for a small result, or `DENSE_RANK() OVER (ORDER BY salary DESC) = 2`, which scales.
3. **Top N and running totals.** Top 3 per department: `row_number` over `partitionBy("department").orderBy(F.col("salary").desc())`, filter `rn <= 3`. Running total: `Window.orderBy("order_date").rowsBetween(Window.unboundedPreceding, Window.currentRow)` with `F.sum("amount").over(w)`; add `partitionBy("customer_id")` for per-customer totals.
4. **Set differences and comparisons.** Customers without orders: `left_anti` join, clearer and often faster than left join plus `isNull`. Records in A not B: `a.join(b, on=["id"], how="left_anti")`, or `a.subtract(b)`, which deduplicates. Compare to the previous row: `lag("value")` over `partitionBy("id").orderBy("updated_at")`, filter `value != prev_value`. Distinct users per day: `groupBy("event_date").agg(F.countDistinct("user_id"))`, no self-join.
5. **Month-over-month growth and checks.** Group by `F.date_format("order_date", "yyyy-MM")` with `sum("amount")`, order by month, `lag` revenue, then `growth_pct = round((revenue - prev) / prev * 100, 2)`. Before shipping, compare counts before and after, check null and duplicate keys, inspect the plan, and check whether input order changes the result.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [
        (1, "C-1", 120.0, "2024-01-05"),
        (2, "C-1", 80.0, "2024-02-10"),
        (3, "C-2", 200.0, "2024-01-20"),
        (4, "C-2", 50.0, "2024-03-02"),
        (5, "C-1", 45.0, "2024-03-15"),
    ],
    ["order_id", "customer_id", "amount", "order_date"],
)

latest_window = Window.partitionBy("customer_id").orderBy(F.col("order_date").desc(), F.col("order_id").desc())
latest = orders.withColumn("rn", F.row_number().over(latest_window)).filter(F.col("rn") == 1).drop("rn")

spend = orders.groupBy("customer_id").agg(F.sum("amount").alias("total_spend"))

result = latest.join(spend, on="customer_id").orderBy(F.col("total_spend").desc())
result.show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports the window and function helpers. |
| 4-13 | Builds a small orders DataFrame with an explicit schema. |
| 15 | Defines the window: one group per customer, newest order first; `order_id` breaks ties. |
| 16 | Numbers rows inside each customer, keeps number 1, then drops the helper column. |
| 18 | Aggregates total spend per customer over all orders. |
| 20 | Joins the latest row to the spend on the shared key and sorts by spend. |
| 21 | Triggers the job and prints the result. |

Expected output:

```output
+-----------+--------+------+----------+-----------+
|customer_id|order_id|amount|order_date|total_spend|
+-----------+--------+------+----------+-----------+
|        C-2|       4|  50.0|2024-03-02|      250.0|
|        C-1|       5|  45.0|2024-03-15|      245.0|
+-----------+--------+------+----------+-----------+
```

## Common mistakes

- **Calling `collect()` in production.** Use `show()` or `take(n)`.
- **A non-deterministic window.** Ordering by a non-unique column alone makes results random; add a tie-breaker such as the id.
- **Using `rank` for deduplication.** Ties keep several rows; use `row_number`. `dropDuplicates()` with no columns compares whole rows.
- **Joining on nullable keys.** Nulls never match and rows disappear. Compare counts after every join or filter.

## Practice

```quiz
{
  "question": "You must keep the newest row per order_id. Which approach is correct?",
  "options": ["df.dropDuplicates(['order_id'])", "row_number over a window ordered by updated_at desc, filter 1", "df.distinct()", "df.groupBy('order_id').first()"],
  "answer": 1,
  "explanation": "dropDuplicates and first() keep an arbitrary row. A window with a deterministic order and row_number = 1 keeps the newest row."
}
```

```exercise
{
  "title": "Top 2 products per category",
  "prompt": "Given sales with columns category, product, revenue, return the two highest-revenue products per category.",
  "starter": "w = Window.partitionBy(...).orderBy(...)\nresult = sales.withColumn(...).filter(...)",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\nw = Window.partitionBy(\"category\").orderBy(F.col(\"revenue\").desc(), F.col(\"product\"))\nresult = sales.withColumn(\"rn\", F.row_number().over(w)).filter(F.col(\"rn\") <= 2).drop(\"rn\")\nresult.show()",
  "explanation": "Partition by the group, order by the metric with a tie-breaker, number the rows, keep the first N."
}
```

## Summary

Coding interviews reward a calm routine: clarify, transform, verify, explain. Most problems are a window, aggregate, join or combination; keep ties deterministic and check counts and nulls.

See also [Second-highest salary](../../cookbook.html#m-001) — to practise a classic salary ranking problem.
