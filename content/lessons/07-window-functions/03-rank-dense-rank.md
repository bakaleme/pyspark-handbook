---
title: rank and dense_rank
summary: Rank rows with ties, and choose between gaps or no gaps.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, ranking]
---

## What is it?

Two window functions that handle ties:

| Function | Tie behavior | Example salaries 120, 90, 90, 80 |
| --- | --- | --- |
| `row_number` | breaks ties arbitrarily | 1, 2, 3, 4 |
| `rank` | same rank for ties, then a gap | 1, 2, 2, 4 |
| `dense_rank` | same rank for ties, no gap | 1, 2, 2, 3 |

```python
F.rank().over(w)
F.dense_rank().over(w)
```

## Why do we need it?

Leaderboards and "Nth highest" questions care about ties. If two people share the top salary, are they both first? Does the next person become third (rank) or second (dense_rank)? The answer depends on the business rule. Choosing the wrong one changes who appears in a "top 2" report.

## A simple real-world example

Salaries: 120k, 90k, 90k, 80k.

- "Top 2 salaries" with `rank` returns 120k and both 90k rows (3 rows).
- "Top 2 salary levels" with `dense_rank` returns 120k and both 90k rows.
- "Top 2 employees" with `row_number` returns exactly 2 rows, but the 90k choice is arbitrary.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">salary: 120, 90, 90, 80</span><span class="flow-arrow">→ rank →</span><span class="flow-box">1, 2, 2, 4</span></div>
  <div class="flow-row"><span class="flow-box">salary: 120, 90, 90, 80</span><span class="flow-arrow">→ dense_rank →</span><span class="flow-box flow-box-accent">1, 2, 2, 3</span></div>
  <figcaption>rank counts positions; dense_rank counts distinct values.</figcaption>
</figure>

1. Rows are partitioned and ordered.
2. `rank` compares the current order value with the previous: equal values share a rank, and the next rank jumps by the number of tied rows.
3. `dense_rank` increments by exactly one after each distinct value.
4. Both need an `orderBy`.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("department").orderBy(F.col("salary").desc())

F.row_number().over(w)
F.rank().over(w)
F.dense_rank().over(w)

# Second highest distinct salary per department
(df
 .withColumn("dr", F.dense_rank().over(w))
 .filter(F.col("dr") == 2))
```

## Commonly used code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", 120000), (2, "Bola", 90000), (3, "Chen", 90000), (4, "Dara", 80000)],
    ["id", "name", "salary"],
)
w = Window.orderBy(F.col("salary").desc())
result = employees.select(
    "name", "salary",
    F.row_number().over(w).alias("row_number"),
    F.rank().over(w).alias("rank"),
    F.dense_rank().over(w).alias("dense_rank"),
)
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates four employees, two with the same salary. |
| 8 | Orders the whole table by salary, highest first. |
| 9 | Starts the projection. |
| 10 | Keeps name and salary. |
| 11 | Adds a unique row number. |
| 12 | Adds the rank with gaps. |
| 13 | Adds the dense rank without gaps. |
| 14 | Closes the projection. |
| 15 | Shows the comparison. |

## Sample input

```text
id | name | salary
1  | Ada  | 120000
2  | Bola | 90000
3  | Chen | 90000
4  | Dara | 80000
```

## Expected output

```output
+----+------+----------+----+----------+
|name|salary|row_number|rank|dense_rank|
+----+------+----------+----+----------+
| Ada|120000|         1|   1|         1|
|Bola| 90000|         2|   2|         2|
|Chen| 90000|         3|   2|         2|
|Dara| 80000|         4|   4|         3|
+----+------+----------+----+----------+
```

The order of Bola and Chen, and therefore their row numbers, is not guaranteed.

## Common mistakes

- **Using `rank` when you need exactly N rows**: ties can return more.
- **Using `row_number` when ties must share a place**: you get an arbitrary winner.
- **Using `rank` for "Nth distinct value"**: gaps make `rank == 2` wrong when the top is tied. Use `dense_rank`.
- **Forgetting `orderBy`**: ranking is meaningless.
- **Forgetting `partitionBy`** when ranking per group.
- **Filtering in the same select** instead of after adding the column.

## Performance tips

- All three need a sort inside each partition; filter first.
- They cost about the same as each other; the window is the expensive part.
- Reuse one window spec across the three functions.
- For "top N by group" with huge groups, consider whether approximate answers are acceptable.

## Interview questions

1. Explain the difference between `row_number`, `rank` and `dense_rank` with an example.
2. How do you find the second highest salary in each department?
3. Which function would you use for a leaderboard where ties share a place?
4. Why does `rank` skip numbers?
5. Which function returns exactly N rows for top N?

## Practice exercises

```quiz
{
  "question": "Salaries 100, 90, 90, 80 are ranked with rank(). What are the ranks?",
  "options": ["1, 2, 2, 3", "1, 2, 3, 4", "1, 2, 2, 4", "1, 1, 2, 3"],
  "answer": 2,
  "explanation": "The two 90s share rank 2, so the next value gets rank 4: the gap equals the number of tied rows."
}
```

```exercise
{
  "title": "Top two salary levels",
  "prompt": "Per department, keep employees whose salary is among the two highest distinct salaries.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"department\").orderBy(F.col(\"salary\").desc())\nresult = employees",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"department\").orderBy(F.col(\"salary\").desc())\nresult = (\n    employees\n    .withColumn(\"dr\", F.dense_rank().over(w))\n    .filter(F.col(\"dr\") <= 2)\n    .drop(\"dr\")\n)",
  "explanation": "dense_rank gives 1 and 2 to the two highest distinct salaries, so every employee tied at those levels is kept."
}
```

## Summary

`rank` and `dense_rank` both share places on ties; `rank` leaves gaps, `dense_rank` does not. Use `row_number` when you need exactly N rows, `rank` when positions matter, and `dense_rank` when you count distinct levels.

See also [dense_rank vs rank](../../cookbook.html#f-003) — to compare dense ranking with gapped ranking.
