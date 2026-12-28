---
title: rank and dense_rank
summary: Rank rows with ties, and choose between gaps or no gaps.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, ranking]
---

## What is it?

`rank` and `dense_rank` are window functions that share a rank on ties. `rank` leaves a gap after ties; `dense_rank` increments by one for the next distinct value. `row_number` ignores ties and gives every row a unique number.

## Example

For salaries 120k, 90k, 90k, 80k, "top 2 salaries" with `rank` returns 120k and both 90k rows. `dense_rank` counts distinct salary levels the same way; `row_number` returns exactly 2 rows but picks one 90k arbitrarily.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">salary: 120, 90, 90, 80</span><span class="flow-arrow">→ rank →</span><span class="flow-box">1, 2, 2, 4</span></div>
  <div class="flow-row"><span class="flow-box">salary: 120, 90, 90, 80</span><span class="flow-arrow">→ dense_rank →</span><span class="flow-box flow-box-accent">1, 2, 2, 3</span></div>
  <figcaption>rank counts positions; dense_rank counts distinct values.</figcaption>
</figure>

| Function | Tie behavior | Example salaries 120, 90, 90, 80 |
| --- | --- | --- |
| `row_number` | breaks ties arbitrarily | 1, 2, 3, 4 |
| `rank` | same rank for ties, then a gap | 1, 2, 2, 4 |
| `dense_rank` | same rank for ties, no gap | 1, 2, 2, 3 |

1. Rows are partitioned and ordered.
2. `rank` compares the current order value with the previous: equal values share a rank, and the next rank jumps by the number of tied rows.
3. `dense_rank` increments by exactly one after each distinct value.
4. Both need an `orderBy`.

## Code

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

Expected output:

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

- **Using `rank` when you need exactly N rows.** Ties can return more.
- **Using `row_number` when ties must share a place.** You get an arbitrary winner.
- **Using `rank` for the Nth distinct value.** Gaps make `rank == 2` wrong when the top is tied; use `dense_rank`.
- **Forgetting `partitionBy`** when ranking per group.

## Practice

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
