---
title: select, filter and where
summary: Choose columns and keep rows with Spark's most used transformations.
minutes: 12
level: Beginner
tags: [pyspark, dataframe, filter, select]
---

## What is it?

`select(...)` returns a DataFrame with only the columns you list. `filter(...)` keeps the rows where a condition is true. `where(...)` is an alias of `filter`.

## Example

HR wants the names and salaries of engineers earning more than 100,000. Filter the rows, then select two columns.

## How it works

Both are **narrow transformations**: each partition is processed on its own, with no data moving between machines.

```diagram
{"name": "narrow-wide", "caption": "select and filter are narrow: each partition is processed on its own.", "alt": "Rows in partitions transformed independently without a shuffle"}
```

1. You build `Column` expressions.
2. Spark adds them to the logical plan.
3. The optimizer pushes filters down and prunes unused columns.
4. An action runs the plan.

Rows are immutable, so each call returns a new DataFrame.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000)],
    ["id", "name", "department", "salary"],
)
engineers = (
    employees
    .filter(F.col("department") == "Engineering")
    .select("name", "salary")
)
engineers.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-6 | Creates a small employees DataFrame. |
| 7-11 | Keeps Engineering rows, then selects name and salary. |
| 12 | Shows the result, which runs the job. |

Use `&`, `|` and `~` for column conditions, not `and`, `or`, `not`. Wrap each condition in parentheses:

```python
df.filter((F.col("status") == "paid") & (F.col("amount") > 100))
```

Expected output:

```output
+----+------+
|name|salary|
+----+------+
| Ada|120000|
|Chen|105000|
+----+------+
```

## Common mistakes

- **Using `and` / `or` on Columns.** Use `&` and `|`.
- **Leaving out parentheses.** `a == 1 & b == 2` parses wrongly; write `(a == 1) & (b == 2)`.
- **Filtering after the column was dropped** by an earlier `select`.
- **Checking nulls with `== None`.** Use `F.col("x").isNull()`.

## Practice

```quiz
{
  "question": "Which filter is correct for rows where status is paid AND amount is over 100?",
  "options": [
    "df.filter(F.col(\"status\") == \"paid\" and F.col(\"amount\") > 100)",
    "df.filter((F.col(\"status\") == \"paid\") & (F.col(\"amount\") > 100))",
    "df.filter(F.col(\"status\") == \"paid\" & F.col(\"amount\") > 100)",
    "df.filter(F.col(\"status\") == \"paid\", F.col(\"amount\") > 100)"
  ],
  "answer": 1,
  "explanation": "Columns need & instead of and, and each comparison needs its own parentheses to avoid operator precedence bugs."
}
```

```exercise
{
  "title": "Paid orders over 100",
  "prompt": "From an orders DataFrame with order_id, customer_id, amount and status, return order_id and amount for paid orders above 100.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders",
  "solution": "from pyspark.sql import functions as F\n\nresult = (\n    orders\n    .filter((F.col(\"status\") == \"paid\") & (F.col(\"amount\") > 100))\n    .select(\"order_id\", \"amount\")\n)",
  "explanation": "Filter first while status is still available, then select. Both conditions are wrapped in parentheses and joined with &."
}
```

## Summary

`select` picks columns and `filter`/`where` picks rows. Filter before you drop the columns you need.

See also [Filter with multiple conditions using where](../../cookbook.html#a-008).
