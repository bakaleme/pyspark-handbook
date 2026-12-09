---
title: Latest Record per Customer
summary: Keep the most recent row for each key, deterministically.
minutes: 12
level: Intermediate
tags: [pyspark, window-functions, deduplication, latest]
---

## What is it?

A classic pattern: for each customer (or order, account, device), keep the most recent record.

```python
w = Window.partitionBy("customer_id").orderBy(F.col("txn_time").desc(), F.col("txn_id").desc())
(df
 .withColumn("rn", F.row_number().over(w))
 .filter(F.col("rn") == 1)
 .drop("rn"))
```

The second order key is a tie-breaker so the result is deterministic.

## Why do we need it?

Tables often keep history: every status change, every transaction, every profile edit. Reports usually need the current state. `dropDuplicates(["customer_id"])` would keep an arbitrary row, which is wrong when "latest" matters. The window version makes the rule explicit.

## A simple real-world example

A transactions table has two rows for customer 7 and one for customer 3. The "current balance" report needs the newest transaction per customer: 50.0 for customer 7 (not 100.0) and 40.0 for customer 3.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">customer 7: t1 10:00, t2 09:30</span><span class="flow-arrow">→ order desc →</span><span class="flow-box">t2, t1</span><span class="flow-arrow">→ rn = 1 →</span><span class="flow-box flow-box-accent">t2</span></div>
  <figcaption>Descending order puts the newest first, so the rule is "keep number 1".</figcaption>
</figure>

1. Partition by the business key.
2. Order by time descending, then by a unique id descending to break ties.
3. `row_number` = 1 marks the newest.
4. Filter and drop the helper column.

Variants:

- `rank` = 1 keeps all rows tied for newest.
- `max(struct(time, other_cols))` per group is an aggregation alternative.
- A left join to the max time works too, but costs an extra join.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("customer_id").orderBy(F.col("txn_time").desc(), F.col("txn_id").desc())

# Keep the latest
df.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

# Keep the latest 2 for history
df.withColumn("rn", F.row_number().over(w)).filter("rn <= 2")
```

## Commonly used code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

transactions = spark.createDataFrame(
    [(1, 7, 100.0, "2024-01-10 10:00:00"), (2, 7, 50.0, "2024-02-01 09:30:00"),
     (3, 3, 40.0, "2024-01-15 12:00:00")],
    ["txn_id", "customer_id", "amount", "txn_time"],
)
w = Window.partitionBy("customer_id").orderBy(F.col("txn_time").desc(), F.col("txn_id").desc())
result = (
    transactions
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") == 1)
    .drop("rn")
)
result.show()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-8 | Creates three transactions, two for customer 7. |
| 9 | Orders per customer by time descending, then id. |
| 10 | Starts the result expression. |
| 11 | Starts from transactions. |
| 12 | Numbers each customer's rows, newest first. |
| 13 | Keeps only the newest. |
| 14 | Removes the helper column. |
| 15 | Closes the expression. |
| 16 | Shows one row per customer. |

## Sample input

```text
txn_id | customer_id | amount | txn_time
1      | 7           | 100.0  | 2024-01-10 10:00:00
2      | 7           | 50.0   | 2024-02-01 09:30:00
3      | 3           | 40.0   | 2024-01-15 12:00:00
```

## Expected output

```output
+------+-----------+------+-------------------+
|txn_id|customer_id|amount|           txn_time|
+------+-----------+------+-------------------+
|     2|          7|  50.0|2024-02-01 09:30:00|
|     3|          3|  40.0|2024-01-15 12:00:00|
+------+-----------+------+-------------------+
```

Row order between customers is not guaranteed.

## Common mistakes

- **Ascending order**: you keep the oldest instead of the newest.
- **No tie-breaker**: two rows with the same timestamp can swap between runs.
- **Using `dropDuplicates` for "latest"**: it keeps an arbitrary row.
- **Comparing timestamps as strings** when the format is not ISO.
- **Null timestamps**: descending order puts nulls last by default, so a row with a null time is not chosen. Decide if that is correct.
- **Filtering to a date range before the window** and then calling the result "latest overall".

## Performance tips

- The window sorts each partition; the partition key and cardinality matter.
- Filter to recent data first if the business allows it.
- Keep the partition key narrow.
- If the table is huge and you only need the latest, consider `max(struct(time, ...))` in a `groupBy`, which avoids sorting all rows.
- Cache if several reports reuse the result.

## Interview questions

1. How do you keep the latest row per customer?
2. Why is `dropDuplicates` not enough?
3. How do you handle ties on the timestamp?
4. What are alternative approaches to the window pattern?
5. How do null timestamps behave when ordering descending?

## Practice exercises

```quiz
{
  "question": "To keep the newest row per customer, how should the window be ordered?",
  "options": [
    "by txn_time ascending",
    "by txn_time descending, with a tie-breaker",
    "by amount descending",
    "without orderBy"
  ],
  "answer": 1,
  "explanation": "Newest first means descending time; adding a unique tie-breaker makes the choice deterministic."
}
```

```exercise
{
  "title": "Latest event per user",
  "prompt": "Events have user_id, event_time and event_type. Keep the newest event for each user.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"user_id\").orderBy(F.col(\"event_time\").desc())\nresult = events",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"user_id\").orderBy(F.col(\"event_time\").desc())\nresult = (\n    events\n    .withColumn(\"rn\", F.row_number().over(w))\n    .filter(F.col(\"rn\") == 1)\n    .drop(\"rn\")\n)",
  "explanation": "The newest event gets row number 1 per user; filtering keeps one row per user."
}
```

## Summary

Latest per key is a ranking problem: partition by key, order by time descending plus a tie-breaker, keep row 1. It is deterministic, unlike `dropDuplicates`, and generalizes to "latest N" by changing the filter.

See also [Latest record per customer](../../cookbook.html#f-009) — to pick the latest record for each customer.
