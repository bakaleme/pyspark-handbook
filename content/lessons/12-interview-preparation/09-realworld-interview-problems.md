---
title: Real-World Interview Problems
summary: The classic PySpark problems, solved with windows, joins and date logic.
minutes: 30
level: Interview
tags: [interview, problems, pyspark]
---

## What is it?

These are the problems that come back in almost every data engineering interview:

- second-highest salary
- latest record per customer
- remove duplicates
- customers without orders
- duplicate transactions
- month-over-month growth
- running totals
- top 3 employees per department
- compare current and previous records
- missing dates
- consecutive login days
- cumulative revenue
- records present in one DataFrame but not another

## Why do we need it?

They look different but use the same small set of patterns. Once you recognize the pattern,
the solution is mostly mechanical. Interviewers like them because they test windows, joins,
aggregation and edge cases in one small problem.

## A simple real-world example

A payment service retries transactions. The same `txn_id` appears twice: once `pending`,
once `success`. If you sum the raw table, you double-count money. You must keep the latest
row per transaction, then reconcile. A second question follows: which days had no
transactions at all? That needs a date spine and an anti join.

## How it works

Match the problem to a pattern before writing code:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Keep latest / dedupe</span><span class="flow-arrow">→</span><span class="flow-box">row_number + filter</span></div>
  <div class="flow-row"><span class="flow-box">Compare to previous</span><span class="flow-arrow">→</span><span class="flow-box">lag / lead</span></div>
  <div class="flow-row"><span class="flow-box">Gaps / missing dates</span><span class="flow-arrow">→</span><span class="flow-box">sequence + left_anti</span></div>
  <div class="flow-row"><span class="flow-box">In A, not in B</span><span class="flow-arrow">→</span><span class="flow-box">left_anti / subtract</span></div>
  <div class="flow-row"><span class="flow-box flow-box-accent">Rank / top N</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">dense_rank / row_number</span></div>
  <figcaption>Name the pattern out loud in the interview; it shows structured thinking.</figcaption>
</figure>

Three rules prevent most mistakes:

1. Define the grain: one row per what?
2. Define the tie-breaker: what makes "latest" deterministic?
3. Check nulls and counts before trusting a join.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("key").orderBy(F.col("ts").desc())
df.withColumn("rn", F.row_number().over(w)).filter("rn = 1")
df.join(other, "key", "left_anti")
df.withColumn("prev", F.lag("value").over(w))
F.sequence(F.lit("2024-01-01").cast("date"), F.lit("2024-01-31").cast("date"), F.expr("interval 1 day"))
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–2 | Imports windows and functions. |
| 4–12 | Builds transactions where `txn_id` 1 appears twice. |
| 14 | Window per transaction, newest first. |
| 15 | Numbers rows, keeps 1, drops the helper column. |
| 17 | Prints raw count, deduped count and the correct revenue. |
| 19–22 | Finds the first and last transaction date. |
| 23 | Expands that range into one row per day. |
| 24 | Lists the days that actually have transactions. |
| 25 | Anti join keeps spine days with no activity, then sorts. |
| 26 | Triggers the job and prints the missing days. |

## Sample input

```text
+------+-----------+------+-------------------+-------+
|txn_id|customer_id|amount|           txn_time| status|
+------+-----------+------+-------------------+-------+
|     1|        C-1| 100.0|2024-01-01 10:00:00|pending|
|     1|        C-1| 100.0|2024-01-01 10:05:00|success|
|     2|        C-2|  50.0|2024-01-02 09:00:00|success|
|     3|        C-1|  75.0|2024-01-04 12:00:00|success|
+------+-----------+------+-------------------+-------+
```

## Expected output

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
- **Forgetting the grain.** "One row per customer" and "one row per order" give different sums.
- **Summing before deduplication.** Revenue doubles.
- **Assuming consecutive dates have consecutive rows.** Use a date spine.
- **Counting nulls as values.** `count(col)` skips them.
- **`NOT IN` with a nullable subquery.** Use `left_anti` or `NOT EXISTS`.
- **Not verifying with a small example.**

## Performance tips

- Filter before windowing; windows shuffle by partition key.
- Use `row_number` when you only need one row.
- Avoid a giant date spine cross join; bound it to the needed range.
- Broadcast small dimension tables.
- Cache a deduped DataFrame if it feeds several downstream steps.
- Compare `explain` plans for window vs self-join alternatives.

## Interview questions

**1. Second-highest salary.**

```python
salaries = employees.select("salary").distinct()
w = Window.orderBy(F.col("salary").desc())
second = salaries.withColumn("rk", F.dense_rank().over(w)).filter("rk = 2")
```

`distinct()` matters: without it, two people with the top salary would make rank 2 wrong.

**2. Latest record per customer.**

```python
w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").desc(), F.col("id").desc())
latest = customers.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

**3. Remove duplicates.**

```python
clean = df.dropDuplicates(["order_id"])
# or, when the newest copy wins:
clean = df.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

**4. Customers without orders.**

```python
no_orders = customers.join(orders, "customer_id", "left_anti")
```

**5. Duplicate transactions.**

```python
dupes = transactions.groupBy("txn_id").count().filter("count > 1")
# keep one row per txn_id:
clean = transactions.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

**6. Month-over-month growth.**

```python
monthly = orders.groupBy(F.date_format("order_date", "yyyy-MM").alias("month")) \
    .agg(F.sum("amount").alias("revenue"))
w = Window.orderBy("month")
mom = monthly.withColumn("prev", F.lag("revenue").over(w)) \
    .withColumn("growth_pct", F.round((F.col("revenue") - F.col("prev")) / F.col("prev") * 100, 2))
```

**7. Running totals.**

```python
w = Window.partitionBy("customer_id").orderBy("order_date") \
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
running = orders.withColumn("running_total", F.sum("amount").over(w))
```

**8. Top 3 employees per department.**

```python
w = Window.partitionBy("department").orderBy(F.col("salary").desc())
top3 = employees.withColumn("rn", F.row_number().over(w)).filter("rn <= 3")
```

**9. Compare current and previous records.**

```python
w = Window.partitionBy("id").orderBy("updated_at")
changes = df.withColumn("prev_value", F.lag("value").over(w)) \
    .filter(F.col("value") != F.col("prev_value"))
```

**10. Missing dates.**

```python
spine = spark.sql("SELECT explode(sequence(to_date('2024-01-01'), to_date('2024-01-31'), interval 1 day)) AS day")
missing = spine.join(active_days, "day", "left_anti")
```

**11. Consecutive login days.**

```python
w = Window.partitionBy("user_id").orderBy("login_date")
streaks = logins.select("user_id", F.to_date("login_at").alias("login_date")).distinct() \
    .withColumn("rn", F.row_number().over(w)) \
    .withColumn("grp", F.date_sub("login_date", F.col("rn").cast("int"))) \
    .groupBy("user_id", "grp").agg(F.count("*").alias("streak_days"))
```

Consecutive days share the same `login_date - row_number`.

**12. Cumulative revenue.**

```python
w = Window.orderBy("order_date").rowsBetween(Window.unboundedPreceding, Window.currentRow)
cumulative = orders.withColumn("cum_revenue", F.sum("amount").over(w))
```

**13. Records in A but not in B.**

```python
only_a = a.join(b, on=["id"], how="left_anti")
# or, comparing all columns and deduplicating:
only_a = a.subtract(b)
```

**14. How do you decide between a window and a self-join?**

A window is simpler and usually faster when you need "within a group, ordered". A self-join is better when rows match on a non-window condition, such as overlapping ranges. Start with the window.

## Practice exercises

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

Nearly every interview problem is a dedupe, a comparison, a gap fill, a set difference or a ranking. Decide the grain, make the order deterministic, and verify with a tiny dataset. Say the pattern out loud and the code becomes short.

See also [Records present in one DataFrame but not another](../../cookbook.html#m-013) — to compare records present in one frame but not another.
