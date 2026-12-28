---
title: lag and lead
summary: Compare a row with the previous or next row in its window.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, lag, lead]
---

## What is it?

`lag(col, offset=1, default=None)` returns the value from `offset` rows before the current row. `lead(col, offset=1, default=None)` returns the value from `offset` rows after it. Both need an ordered window, and the boundary returns the default (null unless you pass one).

## Example

Monthly revenue 100, 150, 120 gives previous revenue null, 100, 150 and growth null, 50, -30. `lag` and `lead` put neighbouring values on the same row without a self join.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Jan: 100</span><span class="flow-arrow">→</span><span class="flow-box">Feb: 150</span><span class="flow-arrow">→</span><span class="flow-box">Mar: 120</span></div>
  <div class="flow-row"><span class="flow-box">lag → null</span><span class="flow-box">lag → 100</span><span class="flow-box">lag → 150</span></div>
  <div class="flow-row"><span class="flow-box">lead → 150</span><span class="flow-box">lead → 120</span><span class="flow-box flow-box-accent">lead → null</span></div>
  <figcaption>The edges of the window have no neighbour, so they get the default.</figcaption>
</figure>

1. Rows are partitioned and sorted.
2. For each row, Spark looks `offset` positions back or forward inside the partition.
3. At the boundary, it returns the default value.
4. The partition resets the lookback: a new customer starts fresh.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

sales = spark.createDataFrame(
    [("2024-01", 100.0), ("2024-02", 150.0), ("2024-03", 120.0)],
    ["month", "revenue"],
)
w = Window.orderBy("month")
result = sales.select(
    "month", "revenue",
    F.lag("revenue").over(w).alias("prev_revenue"),
    F.lead("revenue").over(w).alias("next_revenue"),
    F.round(F.col("revenue") - F.lag("revenue").over(w), 2).alias("growth"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates three months of revenue. |
| 8 | Orders the window by month. |
| 9 | Starts the projection. |
| 10 | Keeps month and revenue. |
| 11 | Adds the previous month's revenue. |
| 12 | Adds the next month's revenue. |
| 13 | Computes growth as current minus previous, rounded. |
| 14 | Closes the projection. |
| 15 | Shows the result. |

Expected output:

```output
+-------+-------+------------+------------+------+
|  month|revenue|prev_revenue|next_revenue|growth|
+-------+-------+------------+------------+------+
|2024-01|  100.0|        null|       150.0|  null|
|2024-02|  150.0|       100.0|       120.0|  50.0|
|2024-03|  120.0|       150.0|        null| -30.0|
+-------+-------+------------+------------+------+
```

## Common mistakes

- **No `orderBy`.** "Previous" has no meaning and results are arbitrary.
- **No `partitionBy`** when comparing per customer. Values leak across groups.
- **Forgetting the boundary default.** The first row's growth is null, not 0.
- **Assuming `lag` skips nulls.** It counts rows, including null ones.

## Practice

```quiz
{
  "question": "What does F.lag(\"amount\").over(w) return for the first row of each partition?",
  "options": ["The first amount", "0", "null (or the given default)", "An error"],
  "answer": 2,
  "explanation": "There is no previous row at the start of a partition, so lag returns the default, which is null unless you pass one."
}
```

```exercise
{
  "title": "Previous transaction amount",
  "prompt": "Per customer, ordered by txn_time, add prev_amount (the previous amount) and delta (amount minus prev_amount).",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"customer_id\").orderBy(\"txn_time\")\nresult = transactions",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"customer_id\").orderBy(\"txn_time\")\nresult = (\n    transactions\n    .withColumn(\"prev_amount\", F.lag(\"amount\").over(w))\n    .withColumn(\"delta\", F.col(\"amount\") - F.col(\"prev_amount\"))\n)",
  "explanation": "The window resets per customer and follows time order; the second column subtracts the previous amount."
}
```

## Summary

`lag` and `lead` bring a neighbouring row's value onto the current row. With an ordered, partitioned window they replace self joins for growth, deltas and gaps. The boundaries return a default, and nulls are counted as rows.

See also [lag: look at the previous row](../../cookbook.html#f-004) — to look at the previous row in a window.
