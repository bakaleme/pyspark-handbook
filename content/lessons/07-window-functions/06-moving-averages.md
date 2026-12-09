---
title: Moving Averages
summary: Smooth a time series with a sliding window frame.
minutes: 12
level: Intermediate
tags: [pyspark, window-functions, moving-average]
---

## What is it?

A moving average is the average over a sliding window of the last `k` rows:

```python
w = Window.orderBy("day").rowsBetween(-2, 0)
df.withColumn("ma_3", F.avg("revenue").over(w))
```

`rowsBetween(-2, 0)` means "two rows back through the current row": a 3-row window that slides down the ordered data.

## Why do we need it?

Raw daily numbers are noisy. A 3-day or 7-day average shows the trend. It is used for sales dashboards, latency metrics, sensor smoothing and anomaly detection. Like other window functions, it keeps one output row per input row.

## A simple real-world example

Daily revenue 100, 120, 80, 140:

- 3-day trailing average: 100, 110, 100, 113.33
- each value uses only today and the two days before it.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">[100]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">[100, 120]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">110</span></div>
  <div class="flow-row"><span class="flow-box">[100, 120, 80]</span><span class="flow-arrow">→ avg →</span><span class="flow-box">100</span></div>
  <div class="flow-row"><span class="flow-box">[120, 80, 140]</span><span class="flow-arrow">→ avg →</span><span class="flow-box flow-box-accent">113.33</span></div>
  <figcaption>The window slides one row at a time and always looks backwards.</figcaption>
</figure>

1. Rows are ordered (and partitioned if you have several series).
2. The frame defines the window for each row: start = position - 2, end = current.
3. At the top of the partition, the frame is shorter: the first row averages only itself.
4. `avg` ignores nulls inside the frame, so missing values reduce the denominator.


Rows vs range:

- `rowsBetween(-2, 0)` = the previous two **rows**, whatever their dates.
- `rangeBetween(-172800, 0)` on a timestamp = the previous **two days** in seconds. Better when dates are missing or irregular.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

# 3-row trailing average
w3 = Window.partitionBy("store_id").orderBy("day").rowsBetween(-2, 0)
df.withColumn("ma_3", F.round(F.avg("revenue").over(w3), 2))

# 7-row trailing average
w7 = Window.partitionBy("store_id").orderBy("day").rowsBetween(-6, 0)
df.withColumn("ma_7", F.avg("revenue").over(w7))

# Centered average (one before, one after)
wc = Window.orderBy("day").rowsBetween(-1, 1)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates four days of revenue. |
| 8 | Orders by day and defines a 3-row trailing frame. |
| 9 | Averages revenue over that frame and rounds it. |
| 10 | Shows the result. |

## Sample input

```text
day        | revenue
2024-01-01 | 100.0
2024-01-02 | 120.0
2024-01-03 | 80.0
2024-01-04 | 140.0
```

## Expected output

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

- **Wrong frame direction**: `rowsBetween(0, 2)` looks forward, not backward.
- **Assuming `rowsBetween` respects dates**: it counts rows. Missing days distort a "3-day" average.
- **Forgetting `partitionBy`** with multiple series: stores mix together.
- **No `orderBy`**: the window has no meaningful slide.
- **Expecting a full window at the start**: the first rows have fewer values.
- **Nulls**: `avg` ignores them, so a null day silently shrinks the window.

## Performance tips

- A bounded rows frame is efficient; range frames on non-numeric order columns can be more expensive.
- Filter and select before the window.
- Reuse one ordered spec for several moving averages where possible.
- Partition by the series key to avoid one giant partition.
- For very large data, pre-aggregating to daily values first makes the window much cheaper.

## Interview questions

1. How do you compute a 7-day moving average?
2. What is the difference between `rowsBetween` and `rangeBetween` here?
3. What does the window contain for the first row?
4. How do nulls affect a moving average?
5. How do you compute a centered moving average?

## Practice exercises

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
