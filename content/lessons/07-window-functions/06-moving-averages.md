---
title: Moving Averages
summary: Smooth a time series with a sliding window frame.
minutes: 12
level: Intermediate
tags: [pyspark, window-functions, moving-average]
---

## What is it?

A **moving average** is the average over a sliding window of the last `k` rows. In PySpark, use `F.avg(...).over(w)` with a frame such as `rowsBetween(-2, 0)` for the current row and two before it.

## Example

Daily revenue 100, 120, 80, 140 has a 3-day trailing average of 100, 110, 100, 113.33. Each value uses today and the two days before it.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">[100]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">[100, 120]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">110</span></div>
  <div class="flow-row"><span class="flow-box">[100, 120, 80]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">[120, 80, 140]</span><span class="flow-arrow">→ avg →</span><span class="flow-box flow-box-accent">113.33</span></div>
  <figcaption>The window slides one row at a time and always looks backwards.</figcaption>
</figure>

1. Rows are ordered, and partitioned if you have several series.
2. The frame sets the window for each row: start = position - 2, end = current.
3. At the top of the partition the frame is shorter; the first row averages only itself.
4. `avg` ignores nulls inside the frame, so missing values reduce the denominator.

`rowsBetween(-2, 0)` counts rows, whatever their dates. `rangeBetween(-172800, 0)` on a timestamp counts the previous two days in seconds, which is better when dates are missing or irregular.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

sales = spark.createDataFrame(
    [("2024-01-01", 100.0), ("2024-01-02", 120.0), ("2024-01-03", 80.0), ("2024-01-04", 140.0)],
    ["day", "revenue"],
)
w = Window.orderBy("day").rowsBetween(-2, 0)
result = sales.withColumn("ma_3", F.round(F.avg("revenue").over(w), 2))
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates four days of revenue. |
| 8 | Orders by day and defines a 3-row trailing frame. |
| 9 | Averages revenue over that frame and rounds it. |
| 10 | Shows the result. |

Expected output:

```output
+----------+-------+------+
|       day|revenue|  ma_3|
+----------+-------+------+
|2024-01-01|  100.0| 100.0|
|2024-01-02|  120.0| 110.0|
|2024-01-03|   80.0| 100.0|
|2024-01-04|  140.0|113.33|
+----------+-------+------+
```

## Common mistakes

- **Wrong frame direction.** `rowsBetween(0, 2)` looks forward, not backward.
- **Assuming `rowsBetween` respects dates.** It counts rows, so missing days distort a "3-day" average.
- **Forgetting `partitionBy`** with multiple series. Stores mix together.
- **Expecting a full window at the start.** The first rows have fewer values.

## Practice

```quiz
{
  "question": "How many rows can rowsBetween(-2, 0) include at most?",
  "options": ["2", "3", "4", "Depends on the partition size"],
  "answer": 1,
  "explanation": "The current row plus two before it: at most 3. At the start of a partition it includes fewer."
}
```

```exercise
{
  "title": "Seven-row moving average",
  "prompt": "Per store, ordered by day, add ma_7: the average revenue over the current and six previous rows, rounded to 2 decimals.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"store_id\").orderBy(\"day\")\nresult = sales",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = (\n    Window.partitionBy(\"store_id\")\n    .orderBy(\"day\")\n    .rowsBetween(-6, 0)\n)\nresult = sales.withColumn(\"ma_7\", F.round(F.avg(\"revenue\").over(w), 2))",
  "explanation": "Seven rows means the current row plus six before it: rowsBetween(-6, 0), partitioned per store."
}
```

## Summary

A moving average is `avg` over a sliding frame. Use `rowsBetween(-k+1, 0)` for a k-row trailing window, partition per series, and order by a unique time column. Choose rows or range depending on whether gaps in time matter.

See also [Moving average](../../cookbook.html#f-007) — to smooth values with a moving average.
