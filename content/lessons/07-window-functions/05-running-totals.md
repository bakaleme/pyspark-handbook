---
title: Running Totals
summary: Accumulate a sum row by row with an ordered window frame.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, cumulative]
---

## What is it?

A **running total** adds the current row to all previous rows in an ordered window frame. Use `sum(...).over(w)` with a frame from `Window.unboundedPreceding` to `Window.currentRow`.

## Example

A customer's transactions in order are +100, +50, +25. The balance after each one is 100, 150, 175, and a second customer starts again at their own first transaction.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">100</span><span class="flow-arrow">→</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">100, 50</span><span class="flow-arrow">→</span><span class="flow-box">150</span></div>
  <div class="flow-row"><span class="flow-box">100, 50, 25</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">175</span></div>
  <figcaption>The frame grows by one row each step; the sum is recomputed over the frame.</figcaption>
</figure>

1. Rows are partitioned by the key and sorted inside each partition.
2. The frame starts at the partition start and ends at the current row.
3. `sum` adds the visible rows.
4. A new partition resets the frame.

| Frame | Effect |
| --- | --- |
| No frame with `orderBy` | `RANGE` frame: tied order values share one total. |
| `rowsBetween(Window.unboundedPreceding, Window.currentRow)` | Strict row-by-row running total. |
| `rowsBetween(Window.unboundedPreceding, Window.unboundedFollowing)` | Whole-partition total on every row. |

In Spark 4.3, `F.counter_diff(col).over(w)` turns a cumulative counter into per-interval deltas. It returns null for the first row and when the counter decreases, so a reset never becomes a negative delta.

## Code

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

Expected output:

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

- **Omitting `rowsBetween`.** The default range frame includes tied rows, so tied order values share a total.
- **Ordering by a non-unique column.** Ties make the running total ambiguous; add a tie-breaker.
- **Forgetting `partitionBy`.** The total runs across the whole table.
- **Mistaking the full-partition frame for a running total.** `unboundedPreceding` to `unboundedFollowing` repeats the final total on every row.

## Practice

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

A running total is `sum` over an ordered frame from the partition start to the current row. Specify `rowsBetween`, partition to reset per key, and order by a unique column. Use Spark 4.3 `counter_diff` for deltas from a cumulative counter with reset handling.

See also [Convert cumulative counters to deltas with counter_diff](../../cookbook.html#n-006) and [Share of group total with an unbounded window](../../cookbook.html#n-014).
