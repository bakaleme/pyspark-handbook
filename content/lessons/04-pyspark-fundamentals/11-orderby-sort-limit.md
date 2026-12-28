---
title: orderBy, sort and limit
summary: Sort rows globally and return the top N with predictable results.
minutes: 11
level: Beginner
tags: [pyspark, sorting, top-n]
---

## What is it?

`orderBy(...)` sorts the whole DataFrame, and `sort(...)` is its alias. `limit(n)` returns a new DataFrame with at most `n` rows.

## Example

A manager asks for the three highest-paid employees. You sort by salary descending and keep three rows.

## How it works

```diagram
{"name": "shuffle", "caption": "A global sort exchanges rows between partitions before sorting.", "alt": "Rows shuffled into range partitions, then sorted inside each partition"}
```

`orderBy` is a **wide transformation**. To sort globally, Spark must move rows so that ranges of values land in the right partitions (range partitioning), then sort each partition.

`limit(n)` takes the first `n` rows of each partition, then keeps the first `n` overall. Combined with `orderBy`, Spark uses a top-N optimization: each partition keeps only its best `n` rows before the final merge.

A DataFrame has no natural row order, so without an explicit sort results can differ between runs and machines. `limit` alone is equally non-deterministic because it takes whichever rows a scan produces first.

Null ordering defaults: ascending puts nulls first; descending puts nulls last. `asc_nulls_first()` and `desc_nulls_last()` are the defaults, while `asc_nulls_last()` and `desc_nulls_first()` override them. For multiple columns, use `ascending=[False, True]` or per-column `.desc()` and `.asc()`; explicit booleans are clearer than the old `ascending=[0, 1]` style.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000), (3, "Chen", "Engineering", 105000), (4, "Dara", "Sales", 130000)],
    ["id", "name", "department", "salary"],
)
top_paid = employees.orderBy(F.col("salary").desc(), F.col("name").asc()).limit(3)
top_paid.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates the four-employee DataFrame shown in the expected output. |
| 7 | Sorts by salary descending, breaks ties by name ascending, and keeps 3 rows. |
| 8 | Displays the result. |

Expected output:

```output
+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  4|Dara|      Sales|130000|
|  1| Ada|Engineering|120000|
|  3|Chen|Engineering|105000|
+---+----+-----------+------+
```

## Common mistakes

- **Using `limit` without `orderBy`.** The rows are arbitrary and may change between runs.
- **Sorting after limiting.** `df.limit(3).orderBy(...)` sorts only three arbitrary rows; sort first.
- **Forgetting tie-breakers.** Two equal salaries can swap places; add a second column such as `id`.
- **Assuming order survives.** A later join, distinct or repartition can destroy it; sort at the end.

## Practice

```quiz
{
  "question": "In a descending sort, where do null values go by default?",
  "options": ["First", "Last", "They are dropped", "Randomly placed"],
  "answer": 1,
  "explanation": "Spark's default is nulls first for ascending and nulls last for descending. Use desc_nulls_first() to override."
}
```

```exercise
{
  "title": "Sort a department report",
  "prompt": "Sort employees by department ascending, then salary descending, and show only the first 5 rows.",
  "starter": "from pyspark.sql import functions as F\n\nresult = employees",
  "solution": "from pyspark.sql import functions as F\n\nresult = (\n    employees\n    .orderBy(F.col(\"department\").asc(), F.col(\"salary\").desc())\n    .limit(5)\n)\nresult.show()",
  "explanation": "Multi-column orderBy sorts by the first key, then breaks ties with the second. The limit comes after the sort."
}
```

## Summary

`orderBy` and `sort` give a global order and require a shuffle; `limit` slices rows and is only meaningful after a sort. Always add tie-breakers and place the limit after the ordering.

See also [Sort rows with orderBy](../../cookbook.html#a-013) — to sort rows before taking the first few.
