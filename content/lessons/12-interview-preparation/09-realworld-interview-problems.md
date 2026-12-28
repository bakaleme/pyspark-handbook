---
title: Real-World Interview Problems
summary: The classic PySpark problems, solved with windows, joins and date logic.
minutes: 30
level: Interview
tags: [interview, problems, pyspark]
---

## What is it?

These problems come back in almost every data engineering interview: second-highest salary, latest record per customer, remove duplicates, customers without orders, duplicate transactions, month-over-month growth, running totals, top 3 per department, compare current and previous records, missing dates, consecutive login days, cumulative revenue, and records in one DataFrame but not another.

## Example

A payment service retries transactions, so the same `txn_id` appears as `pending` and `success`. Summing raw rows double-counts; keep the latest row per transaction, then find days with no transactions with a date spine and anti join.

## How it works

Match the problem to a pattern: keep latest/dedupe → `row_number` plus filter; compare to previous → `lag`/`lead`; gaps → `sequence` plus `left_anti`; in A not B → `left_anti`/`subtract`; top N → `dense_rank`/`row_number`. Define the grain, define the tie-breaker for "latest", and check nulls and counts before trusting a join.

1. **Second-highest salary, latest, dedupe.** Second-highest salary: distinct salaries ordered descending, `dense_rank = 2`; `distinct()` removes duplicate salary values before ranking. Latest per customer: `partitionBy("customer_id").orderBy(updated_at desc, id desc)`, `row_number = 1`. Remove duplicates: `dropDuplicates(["order_id"])`, or a `row_number` window when newest wins. Duplicate transactions: `groupBy("txn_id").count().filter("count > 1")`.
2. **No orders, set difference, comparison.** Customers without orders: `left_anti`. Records in A not B: `left_anti` or `subtract` (compares all columns, deduplicates). Compare current and previous: `lag("value")` over `partitionBy("id").orderBy("updated_at")`, filter `value != prev`.
3. **Running totals, top 3, month-over-month.** Running total: `partitionBy("customer_id").orderBy("order_date").rowsBetween(Window.unboundedPreceding, Window.currentRow)` with `sum("amount")`; cumulative revenue drops `partitionBy`. Top 3 per department: `row_number` over `partitionBy("department").orderBy(salary desc)`, filter `rn <= 3`. Month-over-month: group by `date_format(order_date, "yyyy-MM")`, order by month, `lag` revenue, growth `round((revenue - prev) / prev * 100, 2)`.
4. **Missing dates, consecutive logins.** Missing dates: `sequence(start, end, interval 1 day)`, explode, `left_anti` join active days. Consecutive login days: `row_number` per user ordered by `login_date`, group by `login_date - rn`; a streak shares the difference.
5. **Window vs self-join.** A window is simpler and usually faster for within-group ordered logic; a self-join suits overlapping ranges. Start with the window.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

transactions = spark.createDataFrame(
    [
        (1, "C-1", 100.0, "2024-01-01 10:00:00", "pending"),
        (1, "C-1", 100.0, "2024-01-01 10:05:00", "success"),
        (2, "C-2", 50.0, "2024-01-02 09:00:00", "success"),
        (3, "C-1", 75.0, "2024-01-04 12:00:00", "success"),
    ],
    ["txn_id", "customer_id", "amount", "txn_time", "status"],
)

w = Window.partitionBy("txn_id").orderBy(F.col("txn_time").desc())
deduped = transactions.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

print("raw:", transactions.count(), "deduped:", deduped.count(), "revenue:", deduped.agg(F.sum("amount")).first()[0])

bounds = transactions.select(
    F.min(F.to_date("txn_time")).alias("start"),
    F.max(F.to_date("txn_time")).alias("end"),
)
spine = bounds.select(F.explode(F.sequence("start", "end", F.expr("interval 1 day"))).alias("day"))
active = transactions.select(F.to_date("txn_time").alias("day")).distinct()
missing = spine.join(active, "day", "left_anti").orderBy("day")
missing.show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports windows and functions. |
| 4-12 | Builds transactions where `txn_id` 1 appears twice. |
| 14 | Window per transaction, newest first. |
| 15 | Numbers rows, keeps 1, drops the helper column. |
| 17 | Prints raw count, deduped count and the correct revenue. |
| 19-22 | Finds the first and last transaction date. |
| 23 | Expands that range into one row per day. |
| 24 | Lists the days that actually have transactions. |
| 25 | Anti join keeps spine days with no activity, then sorts. |
| 26 | Triggers the job and prints the missing days. |

Expected output:

```output
raw: 4 deduped: 3 revenue: 225.0
+----------+
|       day|
+----------+
|2024-01-03|
+----------+
```

## Common mistakes

- **Deduplicating without a deterministic order.** Add a tie-breaker such as the id.
- **Using `rank` for deduplication.** Ties keep several rows; use `row_number`.
- **Summing before deduplication.** Revenue doubles; forget the grain and sums change.
- **Assuming consecutive dates have consecutive rows.** Use a date spine. `NOT IN` with a nullable subquery also breaks; use `left_anti` or `NOT EXISTS`.

## Practice

```quiz
{
  "question": "For consecutive login days, you group by login_date - row_number. Why does this work?",
  "options": ["Dates are numbers", "Consecutive days and row numbers both increase by 1, so the difference is constant", "It removes duplicates", "It sorts the data"],
  "answer": 1,
  "explanation": "Inside a streak, each day adds 1 to the date and 1 to the row number, so the difference stays constant. A gap changes it and starts a new group."
}
```

```exercise
{
  "title": "Records in one DataFrame but not another",
  "prompt": "Given orders_today and orders_yesterday with an order_id column, return ids that are new today.",
  "starter": "new_ids = orders_today.join(orders_yesterday, ...)\nnew_ids.show()",
  "solution": "new_ids = orders_today.join(orders_yesterday, on=\"order_id\", how=\"left_anti\")\nnew_ids.show()",
  "explanation": "A left anti join keeps left rows without a match. It is null-safe in behavior and avoids the NOT IN null trap."
}
```

## Summary

Nearly every problem is a dedupe, comparison, gap fill, set difference or ranking. Decide the grain, make the order deterministic, and verify with a tiny dataset.

See also [Records present in one DataFrame but not another](../../cookbook.html#m-013) — to compare records present in one frame but not another.
