---
title: PySpark Coding Questions
summary: "Live-coding patterns for PySpark interviews: dedupe, rank, join and aggregate."
minutes: 28
level: Interview
tags: [interview, pyspark, coding]
---

## What is it?

A PySpark coding interview is a live problem-solving round. You get a DataFrame, a business
question and 20–40 minutes. The usual problems are:

- deduplicate rows, keeping the latest
- second-highest salary
- top N per group
- running totals
- customers without orders
- month-over-month growth
- records present in one DataFrame but not another

## Why do we need it?

The interviewer is not only checking whether the answer works. They watch how you:

1. clarify the schema and edge cases,
2. choose between a window, a join or an aggregate,
3. test with a tiny dataset,
4. explain performance.

Most candidates can write a working query. Fewer can explain why it is correct with ties,
nulls and duplicate keys.

## A simple real-world example

A CDC feed sends several versions of each customer record. The analyst wants the latest
version per customer, plus lifetime spend. You need two ideas: a `row_number` window for the
latest row, and a grouped aggregate for the spend.

## How it works

Use a repeatable four-step method:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Clarify</span><span class="flow-arrow">→</span><span class="flow-box">Transform</span><span class="flow-arrow">→</span><span class="flow-box">Verify</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Explain</span></div>
  <figcaption>State the schema and the tie-breaker, write the transformation, check counts, then discuss cost.</figcaption>
</figure>

1. **Clarify**: column names, key uniqueness, what "latest" means, how ties break.
2. **Transform**: write the smallest chain of Spark expressions.
3. **Verify**: run `show()` and `count()` on a handful of rows you can reason about.
4. **Explain**: mention shuffle, partition pruning and why the window partition is right.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("customer_id").orderBy(F.col("order_date").desc())
df.withColumn("rn", F.row_number().over(w)).filter("rn = 1")
df.groupBy("customer_id").agg(F.sum("amount").alias("total"))
df.join(other, on="customer_id", how="left")
df.dropDuplicates(["order_id"])
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–2 | Imports the window and function helpers. |
| 4–13 | Builds a small orders DataFrame with an explicit schema. |
| 15 | Defines the window: one group per customer, newest order first. |
| 15 | The second sort key `order_id` makes ties deterministic. |
| 16 | Numbers rows inside each customer, keeps number 1, then drops the helper column. |
| 18 | Aggregates total spend per customer over all orders. |
| 20 | Joins the latest row to the spend on the shared key and sorts by spend. |
| 21 | Triggers the job and prints the result. |

## Sample input

```text
+--------+-----------+------+----------+
|order_id|customer_id|amount|order_date|
+--------+-----------+------+----------+
|       1|        C-1| 120.0|2024-01-05|
|       2|        C-1|  80.0|2024-02-10|
|       3|        C-2| 200.0|2024-01-20|
|       4|        C-2|  50.0|2024-03-02|
|       5|        C-1|  45.0|2024-03-15|
+--------+-----------+------+----------+
```

## Expected output

```output
+-----------+--------+------+----------+-----------+
|customer_id|order_id|amount|order_date|total_spend|
+-----------+--------+------+----------+-----------+
|        C-2|       4|  50.0|2024-03-02|      250.0|
|        C-1|       5|  45.0|2024-03-15|      245.0|
+-----------+--------+------+----------+-----------+
```

## Common mistakes

- **Calling `collect()` in production.** Bring back a few rows with `show()` or `take(n)`.
- **A non-deterministic window.** Ordering by a non-unique column alone makes results random
  across runs. Add a tie-breaker such as the id.
- **Forgetting ties.** `rank` keeps ties; `row_number` arbitrarily picks one.
- **Joining on nullable keys.** Nulls never match, so rows silently disappear.
- **Wrong dedupe level.** `dropDuplicates()` with no columns compares whole rows.
- **Using a Python loop with `withColumn`.** Each call adds a projection; use one `select`.
- **Caching everything.** Cache only DataFrames reused more than once.
- **Not checking counts.** Compare `before` and `after` counts after a join or filter.

## Performance tips

- Filter and select before joins and windows.
- Put the high-cardinality column in `partitionBy` carefully; too many partitions means
  tiny tasks.
- Broadcast a small dimension table automatically under the default threshold, or hint it.
- Repartition by the join key before a large shuffle join.
- Prefer built-in functions over UDFs.
- Use `explain("formatted")` to confirm the plan and check for unexpected `Exchange`s.

## Interview questions

**1. Remove duplicate orders, keeping the newest row per `order_id`.**

```python
w = Window.partitionBy("order_id").orderBy(F.col("updated_at").desc())
deduped = orders.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

`dropDuplicates(["order_id"])` keeps an arbitrary row, so use a window when "newest" matters.

**2. Find the second-highest salary.**

```python
salaries = employees.select("salary").distinct().orderBy(F.col("salary").desc())
second = salaries.limit(2).tail(1)  # small result is fine
```

Or with `DENSE_RANK() OVER (ORDER BY salary DESC) = 2`, which scales better.

**3. Top 3 employees per department by salary.**

```python
w = Window.partitionBy("department").orderBy(F.col("salary").desc())
top3 = employees.withColumn("rn", F.row_number().over(w)).filter("rn <= 3")
```

**4. Customers without orders.**

```python
without = customers.join(orders, "customer_id", "left_anti")
```

A left anti join is clearer and often faster than a left join plus `isNull` filter.

**5. Running total of amounts by date.**

```python
w = Window.orderBy("order_date").rowsBetween(Window.unboundedPreceding, Window.currentRow)
running = orders.withColumn("running_total", F.sum("amount").over(w))
```

For per-customer totals, add `partitionBy("customer_id")`.

**6. Month-over-month revenue growth.**

```python
monthly = orders.groupBy(F.date_format("order_date", "yyyy-MM").alias("month")) \
    .agg(F.sum("amount").alias("revenue"))
w = Window.orderBy("month")
growth = monthly.withColumn("prev", F.lag("revenue").over(w)) \
    .withColumn("growth_pct", F.round((F.col("revenue") - F.col("prev")) / F.col("prev") * 100, 2))
```

**7. Records in A but not in B.**

```python
only_a = a.join(b, on=["id"], how="left_anti")
```

Or `a.subtract(b)`, which deduplicates as a side effect.

**8. Compare a row to the previous version.**

```python
w = Window.partitionBy("id").orderBy("updated_at")
changed = df.withColumn("prev_value", F.lag("value").over(w)).filter(
    F.col("value") != F.col("prev_value")
)
```

**9. Count distinct users per day without a self-join.**

```python
events.groupBy("event_date").agg(F.countDistinct("user_id").alias("users"))
```

**10. What would you check before shipping your solution?**

Counts before and after, nulls in keys, duplicate keys in the join, the physical plan, and
whether the result changes when the input order changes.

## Practice exercises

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

Coding interviews reward a calm, repeatable routine: clarify, transform, verify, explain.
Most problems are a window, an aggregate, a join or a combination. Write the smallest correct
chain, make ties deterministic, and always sanity-check counts and nulls.

See also [Second-highest salary](../../cookbook.html#m-001) — to practise a classic salary ranking problem.
