---
title: orderBy, sort and limit
summary: Sort rows globally and return the top N with predictable results.
minutes: 11
level: Beginner
tags: [pyspark, sorting, top-n]
---

## What is it?

- `orderBy(...)` sorts the whole DataFrame. `sort(...)` is its alias.
- `limit(n)` returns a new DataFrame with at most `n` rows.

```python
df.orderBy("salary")
df.sort(F.col("salary").desc())
df.limit(10)
```

## Why do we need it?

Reports need ranking ("top 10 customers"), and tests need deterministic output. A DataFrame has no natural row order: without an explicit sort, results can differ between runs and machines. `limit` alone is equally non-deterministic, because it just takes whichever rows a scan produces first.

## A simple real-world example

A manager asks for the three highest-paid employees. You sort by salary descending and keep three rows.

## How it works

```diagram
{"name": "shuffle", "caption": "A global sort exchanges rows between partitions before sorting.", "alt": "Rows shuffled into range partitions, then sorted inside each partition"}
```

`orderBy` is a **wide transformation**. To sort globally, Spark must move rows so that ranges of values land in the right partitions (range partitioning), then sort each partition.


`limit(n)` takes the first `n` rows of each partition, then keeps the first `n` overall. Combined with `orderBy`, Spark uses a top-N optimization: each partition keeps only its best `n` rows before the final merge.

Null ordering defaults: ascending puts nulls first; descending puts nulls last. Make it explicit when it matters: `asc_nulls_first()` and `desc_nulls_last()` are the defaults, while `asc_nulls_last()` and `desc_nulls_first()` override them.

## PySpark syntax

```python
from pyspark.sql import functions as F

df.orderBy("salary")                                  # ascending
df.orderBy("salary", ascending=False)
df.sort(F.col("salary").desc(), F.col("name").asc())

# Multi-column, mixed directions — two equivalent spellings:
df.orderBy(["weight", "visibility"], ascending=[False, True])   # weight desc, visibility asc
df.orderBy(F.col("weight").desc(), F.col("visibility").asc())   # same result, per-column

df.orderBy(F.col("salary").asc_nulls_first())     # default for ascending
df.orderBy(F.col("salary").desc_nulls_last())     # default for descending
df.orderBy(F.col("salary").asc_nulls_last())      # override: nulls last when ascending
df.orderBy(F.col("salary").desc_nulls_first())    # override: nulls first when descending

df.limit(5)
df.orderBy(F.col("salary").desc()).limit(3)             # top 3
```

Older tutorials write `ascending=[0, 1]`. That still works (0 and 1 are falsy/truthy), but explicit booleans `ascending=[False, True]` are clearer and are the recommended style in Python and PySpark 4.3. The per-column `.desc()` / `.asc()` spelling avoids the list entirely.

## Commonly used code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000), (3, "Chen", "Engineering", 105000), (4, "Dara", "Sales", 130000)],
    ["id", "name", "department", "salary"],
)
top_paid = employees.orderBy(F.col("salary").desc(), F.col("name").asc()).limit(3)
top_paid.show()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates the four-employee DataFrame shown in Sample input. |
| 7 | Sorts by salary descending, breaks ties by name ascending (`desc()` then `asc()` — mixed directions per column), and keeps 3 rows. |
| 8 | Displays the result. |

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Sales       | 90000
3  | Chen | Engineering | 105000
4  | Dara | Sales       | 130000
```

## Expected output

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
- **Sorting after limiting.** `df.limit(3).orderBy(...)` sorts only those three arbitrary rows. Sort first.
- **Forgetting tie-breakers.** Two equal salaries can swap places. Add a second column, such as `id`.
- **Assuming order survives.** A later join, distinct or repartition can destroy it. Sort at the end.
- **Surprised by null placement.** Use `asc_nulls_first()` / `desc_nulls_last()` (the defaults) or `asc_nulls_last()` / `desc_nulls_first()` to be explicit.
- **Reading `ascending=[0, 1]` in old tutorials.** It works, but prefer booleans `ascending=[False, True]` — or per-column `.desc()` / `.asc()` — so the direction is obvious at a glance.
- **Sorting huge data just for a report.** Aggregate first, or sort within partitions.

## Performance tips

- Filter and aggregate before sorting: fewer rows to shuffle.
- `orderBy(...).limit(n)` is optimized as top-N; keep the limit right after the sort.
- Use `sortWithinPartitions` if you only need order inside each partition, not globally.
- Sort by a simple native key rather than an expensive expression.
- Inspect `explain()` for the `Exchange rangepartitioning` and `TakeOrderedAndProject` operators.

## Interview questions

1. What is the difference between `sort` and `orderBy`?
2. Does `orderBy` cause a shuffle? Why?
3. What does `limit(5)` return without a sort?
4. Where do nulls appear when sorting ascending? And descending?
5. How is `orderBy(...).limit(n)` optimized?
6. How do you sort one column descending and another ascending — with `ascending=[...]` and with column methods?

## Practice exercises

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

`orderBy`/`sort` give a global order and require a shuffle. `limit` slices rows, and is only meaningful after a sort. Always add tie-breakers, and place the limit after the ordering.

See also [Sort rows with orderBy](../../cookbook.html#a-013) — to sort rows before taking the first few.
