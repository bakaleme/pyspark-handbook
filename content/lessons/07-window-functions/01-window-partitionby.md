---
title: Window and partitionBy
summary: Compute per-group values without collapsing rows, using window specs.
minutes: 13
level: Intermediate
tags: [pyspark, window-functions, partitions]
video: window-functions
videoCaption: "Rows are partitioned and ordered, then ranked without collapsing rows."
chapters:
  - { time: 0, label: "Window functions compute over a group of rows" }
  - { time: 3, label: "PARTITION BY splits the rows into independen…" }
  - { time: 9, label: "ORDER BY sorts the rows inside each partition" }
  - { time: 15, label: "row_number() numbers rows in each partition" }
  - { time: 22, label: "rank() shares a number on ties, then skips" }
  - { time: 29, label: "lag() reads the previous row's value" }
  - { time: 36, label: "No rows collapse" }
  - { time: 42, label: "The window sees many rows; the output keeps…" }
---

## What is it?

A **window function** computes a value for each row by looking at a group of related rows called a window, while keeping every row in the output. The `Window` class describes that group with `partitionBy`, `orderBy` and a frame.

## Example

An HR report wants each employee's salary, the average for their department and the difference from that average. One row per employee, with two extra columns; a `groupBy` would return only one row per department.

## How it works

```diagram
{"name": "partitions", "caption": "Window work happens inside each partition: groups are processed independently.", "alt": "Rows grouped by key into partitions, each processed with a window function"}
```

1. Rows are shuffled so each partition key lands together.
2. Inside each group, rows are ordered if the spec says so.
3. The frame decides which rows are visible to the function for the current row.
4. The function computes a value, and the current row keeps its identity.

With `orderBy` and no explicit frame, Spark uses `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`, which includes tied rows. Specify `rowsBetween` when you need a row-by-row frame.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Engineering", 90000), (3, "Chen", "Sales", 105000)],
    ["id", "name", "department", "salary"],
)
dept_window = Window.partitionBy("department")
result = employees.withColumn(
    "dept_avg",
    F.round(F.avg("salary").over(dept_window), 0),
).withColumn(
    "diff_from_avg",
    F.col("salary") - F.col("dept_avg"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates three employees in two departments. |
| 8 | Defines a window grouped by department, with no ordering. |
| 9 | Adds the department average as a column. |
| 10 | Names the new column. |
| 11 | Averages salary over the window and rounds it. |
| 12 | Starts a second column. |
| 13 | Names it. |
| 14 | Subtracts the average from the row's salary. |
| 15 | Closes the call. |
| 16 | Shows the rows. |

Expected output:

```output
+---+----+-----------+------+--------+-------------+
| id|name| department|salary|dept_avg|diff_from_avg|
+---+----+-----------+------+--------+-------------+
|  1| Ada|Engineering|120000|105000.0|      15000.0|
|  2|Bola|Engineering| 90000|105000.0|     -15000.0|
|  3|Chen|      Sales|105000|105000.0|          0.0|
+---+----+-----------+------+--------+-------------+
```

## Common mistakes

- **No `partitionBy`.** The window spans the whole table, which puts everything in one partition.
- **No `orderBy` for rank or lag functions.** Results are arbitrary.
- **Referencing a window alias in the same select.** Use a second `withColumn` or `select`.
- **Ignoring the default frame.** Running sums with ties can double-count without `rowsBetween`.

## Practice

```quiz
{
  "question": "What does Window.partitionBy(\"department\") do?",
  "options": [
    "Sorts rows by department",
    "Groups rows into independent windows per department",
    "Removes duplicate departments",
    "Collapses to one row per department"
  ],
  "answer": 1,
  "explanation": "partitionBy defines the groups the window function sees. Rows are not collapsed: each row is evaluated against its own department's rows."
}
```

```exercise
{
  "title": "Compare with the department maximum",
  "prompt": "Add max_salary (the maximum salary in the row's department) and gap (that maximum minus the row's salary).",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"department\")\nresult = employees",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"department\")\nresult = (\n    employees\n    .withColumn(\"max_salary\", F.max(\"salary\").over(w))\n    .withColumn(\"gap\", F.col(\"max_salary\") - F.col(\"salary\"))\n)",
  "explanation": "max over the department window is repeated on every row; the second withColumn can then use it."
}
```

## Summary

Windows compute across related rows without losing any. `partitionBy` defines the groups, `orderBy` the order, and a frame the visible rows. They cost a shuffle and often a sort, but they unlock per-row comparisons that `groupBy` cannot express.

See also [Window aggregate: total per partition](../../cookbook.html#f-011) — to compute a total inside each partition.
