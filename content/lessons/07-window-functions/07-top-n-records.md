---
title: Top N Records
summary: Keep the best N rows per group with a ranking window.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, top-n]
---

## What is it?

The top-N pattern:

```python
w = Window.partitionBy("department").orderBy(F.col("salary").desc())
(df
 .withColumn("rn", F.row_number().over(w))
 .filter(F.col("rn") <= 3)
 .drop("rn"))
```

Number rows inside each group, then keep the ones with a number at or below N.

## Why do we need it?

"Top 3 products per category", "highest paid per department", "last 5 events per user" are everywhere in analytics and interviews. A global `orderBy().limit()` only gives one global list. To reset the ranking per group, you need a window.

## A simple real-world example

An HR report wants the two highest-paid employees in each department. Engineering and Sales each keep two rows, regardless of how the salaries compare across departments.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">group A: 10, 8, 8, 5</span><span class="flow-arrow">→ row_number →</span><span class="flow-box">1, 2, 3, 4</span><span class="flow-arrow">→ ≤ 2 →</span><span class="flow-box flow-box-accent">10, 8</span></div>
  <div class="flow-row"><span class="flow-box">group A: 10, 8, 8, 5</span><span class="flow-arrow">→ rank →</span><span class="flow-box">1, 2, 2, 4</span><span class="flow-arrow">→ ≤ 2 →</span><span class="flow-box flow-box-accent">10, 8, 8</span></div>
  <figcaption>Same data, different tie rules. Choose based on whether N means rows or places.</figcaption>
</figure>

1. Partition by the group key.
2. Order by the metric, descending, plus a tie-breaker.
3. Add `row_number`, `rank` or `dense_rank`.
4. Filter on the rank column.
5. Drop the helper column.

Choice of function:

- `row_number`: exactly N rows, ties broken arbitrarily.
- `rank`: all rows tied at a kept position, so you can get more than N.
- `dense_rank`: N distinct values, so ties at the last level are all kept.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("department").orderBy(F.col("salary").desc())

# Exactly N rows per group
df.withColumn("rn", F.row_number().over(w)).filter("rn <= 3")

# N distinct salary levels, ties included
df.withColumn("rk", F.dense_rank().over(w)).filter("rk <= 3")

# Global top N (no partition)
df.orderBy(F.col("salary").desc()).limit(3)
```

## Commonly used code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Engineering", 90000),
     (3, "Chen", "Sales", 105000), (4, "Dara", "Sales", 130000)],
    ["id", "name", "department", "salary"],
)
w = Window.partitionBy("department").orderBy(F.col("salary").desc())
result = (
    employees
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") <= 2)
    .drop("rn")
)
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-8 | Creates four employees in two departments. |
| 9 | Ranks within each department by salary, highest first. |
| 10 | Starts the result expression. |
| 11 | Starts from employees. |
| 12 | Adds a per-department row number. |
| 13 | Keeps only the first two of each department. |
| 14 | Removes the helper column. |
| 15 | Closes the expression. |
| 16 | Shows the result. |

## Sample input

```text
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Engineering | 90000
3  | Chen | Sales       | 105000
4  | Dara | Sales       | 130000
```

## Expected output

```output
+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ada|Engineering|120000|
|  2|Bola|Engineering| 90000|
|  4|Dara|      Sales|130000|
|  3|Chen|      Sales|105000|
+---+----+-----------+------+
```

Group order in the output is not guaranteed; the order inside each group is.

## Common mistakes

- **Using `limit` for per-group top N**: it only works globally.
- **Filtering before ranking**: you may drop rows that should have been kept.
- **Forgetting a tie-breaker**: `row_number` results can change between runs.
- **Using `rank` and expecting exactly N rows**: ties can add rows.
- **No `partitionBy`**: you rank globally.
- **Trying to filter on the window expression without adding it as a column.**

## Performance tips

- The window sorts every row in each partition, even if you keep only a few. Filter first when possible.
- If groups are small and numerous, the cost is manageable; one hot group is the danger.
- Reuse one window spec for several metrics.
- For global top N, `orderBy().limit()` is optimized (top-N) and cheaper than a global window.
- Check skew in the Spark UI.

## Interview questions

1. How do you get the top 3 rows per group?
2. What is the difference between `row_number` and `rank` for top N?
3. How do you get the global top N?
4. Why must you add the rank as a column before filtering?
5. What if the metric has ties at the boundary?

## Practice exercises

```quiz
{
  "question": "Salaries in a group are 10, 8, 8, 5. Which window gives exactly 2 rows for top 2?",
  "options": ["rank", "dense_rank", "row_number", "sum"],
  "answer": 2,
  "explanation": "row_number breaks ties arbitrarily and returns exactly two rows. rank would return three rows (10, 8, 8)."
}
```

```exercise
{
  "title": "Top product per category",
  "prompt": "Products have category and revenue. Keep the single highest-revenue product per category.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"category\").orderBy(F.col(\"revenue\").desc())\nresult = products",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"category\").orderBy(F.col(\"revenue\").desc())\nresult = (\n    products\n    .withColumn(\"rn\", F.row_number().over(w))\n    .filter(F.col(\"rn\") == 1)\n    .drop(\"rn\")\n)",
  "explanation": "row_number assigns 1 to the best row of each category; filtering on 1 keeps exactly one per category."
}
```

## Summary

Top N per group is rank-then-filter. Use `row_number` for exactly N rows and `dense_rank` when ties should all survive. Always partition by the group, order with a tie-breaker, and filter after adding the rank column.

See also [Top N per group](../../cookbook.html#f-008) — to keep only the top rows per group.
