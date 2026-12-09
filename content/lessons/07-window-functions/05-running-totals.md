---
title: Running Totals
summary: Accumulate a sum row by row with an ordered window frame.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, cumulative]
---

## What is it?

A running (cumulative) total adds the current row to all previous rows in the window:

```python
w = (
    Window.partitionBy("customer_id")
    .orderBy("txn_id")
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
)
df.withColumn("running_total", F.sum("amount").over(w))
```

The frame `unboundedPreceding → currentRow` means "everything from the start of the partition up to me".

## Why do we need it?

Running totals show progress over time: account balance after each transaction, cumulative revenue, items processed so far. `groupBy` cannot do this because it collapses rows: you would lose the intermediate points.

## A simple real-world example

A customer's transactions in order: +100, +50, +25. The balance after each one is 100, 150, 175. A second customer starts again at their own first transaction.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">100</span><span class="flow-arrow">→</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">100, 50</span><span class="flow-arrow">→</span><span class="flow-box">150</span></div>
  <div class="flow-row"><span class="flow-box">100, 50, 25</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">175</span></div>
  <figcaption>The frame grows by one row each step; the sum is recomputed over the frame.</figcaption>
</figure>

1. Rows are partitioned by the key and sorted inside each partition.
2. The frame grows with each row: it always starts at the partition start and ends at the current row.
3. `sum` adds the visible rows.
4. A new partition resets the frame.


Why specify the frame? With `orderBy` and no frame, the default is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`. Range includes all rows with the same order value (peers), so tied rows get the same total. `rowsBetween` counts physical rows instead.

### The three frames you must tell apart

| Frame | Window per row | Effect |
| --- | --- | --- |
| *(no frame)* with `orderBy` | `RANGE UNBOUNDED PRECEDING → CURRENT ROW` | All tied order values share one total: rows `(2024-01, 10)` and `(2024-01, 20)` both show 30 |
| `rowsBetween(Window.unboundedPreceding, Window.currentRow)` | Partition start → this physical row | Strict row-by-row running total: 10, then 30 |
| `rowsBetween(Window.unboundedPreceding, Window.unboundedFollowing)` | The whole partition, on every row | Partition/table total repeated per row — divide by it for share-of-total and margin KPIs |

### `counter_diff`: deltas from a cumulative counter (Spark 4.3)

Meter and device counters only increase. `F.counter_diff(col).over(w)` turns such a monotonic counter into the per-interval delta directly:

```python
F.counter_diff("counter").over(Window.orderBy("ts"))   # first row and resets -> null
```

It needs a window ordered by time, partitioned by whatever identifies the series. Hand-writing `col - lag(col)` leaves resets (a counter dropping back to zero) to you; `counter_diff` returns null for the first row in each series and for intervals where the counter decreased, so a reset never becomes a negative delta.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = (
    Window.partitionBy("customer_id")
    .orderBy("txn_id")
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
)
df.withColumn("running_total", F.sum("amount").over(w))

# Running count and average work the same way
df.withColumn("running_count", F.count("*").over(w))
df.withColumn("running_avg", F.avg("amount").over(w))

# Full-partition total on every row: share of total / margin KPIs
w_total = (
    Window.partitionBy("customer_id")
    .rowsBetween(Window.unboundedPreceding, Window.unboundedFollowing)
)
df.withColumn("share", F.col("amount") / F.sum("amount").over(w_total))

# Spark 4.3: per-interval delta from a cumulative counter (null on first row / reset)
df.withColumn("delta", F.counter_diff("counter").over(Window.orderBy("ts")))
```

## Commonly used code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

transactions = spark.createDataFrame(
    [(1, 7, 100.0), (2, 7, 50.0), (3, 7, 25.0), (4, 3, 40.0)],
    ["txn_id", "customer_id", "amount"],
)
w = Window.partitionBy("customer_id").orderBy("txn_id").rowsBetween(
    Window.unboundedPreceding, Window.currentRow
)
result = transactions.withColumn("running_total", F.sum("amount").over(w))
result.orderBy("txn_id").show()

w_total = Window.partitionBy("customer_id").rowsBetween(
    Window.unboundedPreceding, Window.unboundedFollowing
)
with_share = result.withColumn("share", F.col("amount") / F.sum("amount").over(w_total))
with_share.orderBy("txn_id").show()

counters = spark.createDataFrame(
    [(1, 100), (2, 150), (3, 175)],
    ["seq", "counter"],
)
counters.withColumn("delta", F.counter_diff("counter").over(Window.orderBy("seq"))).show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates four transactions for two customers. |
| 8 | Starts a window spec: per customer, ordered by transaction id. |
| 9 | Sets the frame from partition start to the current row. |
| 10 | Closes the frame definition. |
| 11 | Adds the cumulative sum as a column. |
| 12 | Shows the result. |
| 14-16 | Defines a whole-partition frame, start to end, per customer. |
| 17 | Divides each amount by that full total to get its share. |
| 18 | Shows amount and share per transaction. |
| 20-23 | Creates a cumulative counter series: 100, 150, 175. |
| 24 | Computes per-interval deltas with Spark 4.3 `counter_diff`; the first row shows null. |

## Sample input

```text
txn_id | customer_id | amount
1      | 7           | 100.0
2      | 7           | 50.0
3      | 7           | 25.0
4      | 3           | 40.0

counters: seq 1 -> counter 100, seq 2 -> 150, seq 3 -> 175
```

## Expected output

```output
+------+-----------+------+-------------+
|txn_id|customer_id|amount|running_total|
+------+-----------+------+-------------+
|     1|          7| 100.0|        100.0|
|     2|          7|  50.0|        150.0|
|     3|          7|  25.0|        175.0|
|     4|          3|  40.0|         40.0|
+------+-----------+------+-------------+

+------+-----------+------+-------------+-------------------+
|txn_id|customer_id|amount|running_total|              share|
+------+-----------+------+-------------+-------------------+
|     1|          7| 100.0|        100.0| 0.5714285714285714|
|     2|          7|  50.0|        150.0| 0.2857142857142857|
|     3|          7|  25.0|        175.0|0.14285714285714285|
|     4|          3|  40.0|         40.0|                1.0|
+------+-----------+------+-------------+-------------------+

+---+-------+-----+
|seq|counter|delta|
+---+-------+-----+
|  1|    100| NULL|
|  2|    150|   50|
|  3|    175|   25|
+---+-------+-----+
```

Partition order in the output is not guaranteed; customer 3 may appear first.

## Common mistakes

- **Omitting `rowsBetween`**: the default range frame includes tied rows, so two rows with the same order value get the same (final) total.
- **Ordering by a non-unique column**: ties make the order (and the running total) ambiguous. Add a tie-breaker.
- **Forgetting `partitionBy`**: the total runs across the whole table.
- **Filtering before the window**: the removed rows no longer contribute.
- **Summing nulls**: `sum` ignores them, which may hide missing data.
- **Using `groupBy` and expecting intermediate rows.**
- **Mistaking the full-partition frame for a running total**: `unboundedPreceding → unboundedFollowing` repeats the final total on every row. That is right for share-of-total, wrong for a balance progression.
- **Treating a null `counter_diff` as a bug**: the first row of each series — and any interval where the counter resets — is null by design.

## Performance tips

- One window spec shared by several accumulations costs one sort.
- `rowsBetween` with a bounded frame is cheaper than an unbounded one for some functions.
- Filter and select before the window.
- Skewed partition keys make one task do all the work.
- If you only need the final total per group, use `groupBy`.

## Interview questions

1. How do you compute a running total without collapsing rows?
2. What is the default frame when `orderBy` is present?
3. What is the difference between `rowsBetween` and `rangeBetween`?
4. How do you reset a running total per group?
5. Why is the order column's uniqueness important?
6. What are the results of the default frame, `rowsBetween(unboundedPreceding, currentRow)`, and `rowsBetween(unboundedPreceding, unboundedFollowing)` when two rows tie on the order value?
7. How does Spark 4.3 `counter_diff` handle the first row and a counter reset?

## Practice exercises

```quiz
{
  "question": "Which frame computes a strict row-by-row running total?",
  "options": [
    "rowsBetween(Window.currentRow, Window.unboundedFollowing)",
    "rowsBetween(Window.unboundedPreceding, Window.currentRow)",
    "rowsBetween(-1, 1)",
    "No frame at all"
  ],
  "answer": 1,
  "explanation": "From the start of the partition to the current row accumulates every row up to and including the current one."
}
```

```exercise
{
  "title": "Cumulative monthly revenue",
  "prompt": "Order sales by month and add cumulative_revenue, the running sum of revenue.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.orderBy(\"month\").rowsBetween(Window.unboundedPreceding, Window.currentRow)\nresult = sales",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.orderBy(\"month\").rowsBetween(Window.unboundedPreceding, Window.currentRow)\nresult = sales.withColumn(\"cumulative_revenue\", F.sum(\"revenue\").over(w))",
  "explanation": "The ordered frame accumulates revenue month by month; without rowsBetween, tied months would share a total."
}
```

## Summary

A running total is `sum` over an ordered frame from the partition start to the current row. Specify `rowsBetween` to avoid tie effects (the default `RANGE` frame makes tied rows share a total), partition to reset per key, and order by a unique column. Use `rowsBetween(unboundedPreceding, unboundedFollowing)` when every row needs the whole-partition total (share-of-total KPIs), and Spark 4.3 `counter_diff` to turn a cumulative counter into per-interval deltas with reset handling. Runnable versions: [Convert cumulative counters to deltas with counter_diff](../../cookbook.html#n-006) and [Share of group total with an unbounded window](../../cookbook.html#n-014) in the PySpark Cookbook.
