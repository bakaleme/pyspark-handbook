---
title: select, filter and where
summary: Choose columns and keep rows with Spark's most used transformations.
minutes: 12
level: Beginner
tags: [pyspark, dataframe, filter, select]
---

## What is it?

- `select(...)` returns a DataFrame with only the listed columns or expressions.
- `filter(...)` keeps the rows where a condition is true.
- `where(...)` is an alias of `filter`; they do exactly the same thing.

```python
df.select("name", "salary")
df.filter(df.salary > 100000)
df.where("department = 'Engineering'")
```

## Why do we need it?

Almost every job can be described as "take these columns, keep these rows". Selecting early reduces the data moving through the plan. Filtering early removes rows you never need. These two operations are the core of data cleaning.

## A simple real-world example

HR asks: "Give me the names and salaries of engineers earning more than 100,000." That is one filter and one select.

## How it works

```diagram
{"name": "narrow-wide", "caption": "select and filter are narrow: each partition is processed on its own.", "alt": "Rows in partitions transformed independently without a shuffle"}
```

`select` and `filter` are **narrow transformations**: each input partition produces one output partition, with no data moving between machines.


1. You build `Column` expressions.
2. Spark adds them to a logical plan.
3. The optimizer pushes filters down and prunes unused columns.
4. An action runs the plan.

Rows are immutable, so each call returns a new DataFrame.

## PySpark syntax

```python
from pyspark.sql import functions as F

df.select("name", "salary")
df.select(F.col("name"), (F.col("salary") * 1.1).alias("raised"))

df.filter(F.col("salary") > 100000)
df.where("salary > 100000")          # SQL-style string

df.filter((F.col("salary") > 100000) & (F.col("department") == "Engineering"))
df.filter(~(F.col("department") == "Sales"))   # NOT
```

Use `&`, `|`, `~` for column conditions, not `and`, `or`, `not`. Wrap each condition in parentheses.

Build filters progressively:

```python
# 1. Single equality
df.filter(F.col("department") == "Engineering")

# 2. Compound conditions: & (AND), | (OR) — parentheses around each condition
df.filter((F.col("department") == "Engineering") & (F.col("salary") > 100000))
df.filter((F.col("department") == "Engineering") | (F.col("department") == "Sales"))

# 3. Nulls and membership together: isin(...) OR isNull()
df.filter(F.col("department").isin("Engineering", "Sales") | F.col("city").isNull())
```

**Spark 4.3 `DataFrame.zip()`:** to combine two column projections taken from the *same*
base DataFrame, zip them instead of joining: `df.select("id", "name").zip(df.select("department", "salary"))`
returns one DataFrame with all four columns and no shuffle. The two sides must share the
same base plan; it is not a general join.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-6 | Creates a small employees DataFrame with four columns. |
| 7 | Opens a chained expression. |
| 8 | Starts from the employees DataFrame. |
| 9 | Keeps only rows where department is Engineering. |
| 10 | Projects the result down to two columns. |
| 11 | Closes the expression. |
| 12 | Shows the result, which runs the job. |

Order matters: filtering before selecting works because `department` still exists. If you select first, the later filter cannot see `department`.

## Sample input

```text
employees
+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ada|Engineering|120000|
|  2|Bola|      Sales| 90000|
|  3|Chen|Engineering|105000|
|  4|Dara|      Sales|130000|
+---+----+-----------+------+
```

## Expected output

```output
+----+------+
|name|salary|
+----+------+
| Ada|120000|
|Chen|105000|
+----+------+
```

## Common mistakes

- **Using `and` / `or`**: `(col > 1) and (col < 5)` raises an error for Columns. Use `&` and `|`.
- **Missing parentheses**: `&` binds tighter than `==`, so `a == 1 & b == 2` parses wrongly.
- **Filtering after the column was dropped** by an earlier `select`.
- **Comparing with the wrong type**: `F.col("salary") > "100000"` compares a number with a string and can give surprising results.
- **Using `== None`** to find nulls. Use `F.col("x").isNull()`.
- **Writing `=` inside a Column expression**: `F.col("x") = 1` is not Python.
- **Expecting a preserved row order.** There is none without `orderBy`.

## Performance tips

- Filter as early as possible: fewer rows flow through later stages.
- Select only the columns you need; Spark then reads less data from columnar files.
- Keep predicates simple and on native types so Spark can push them to the source.
- Avoid Python UDFs in filters; built-in expressions run in the JVM.
- Both operations are shuffle-free. If a plan shows a shuffle after a filter, something else (such as a join or aggregation) caused it.
- To merge sibling projections of one DataFrame, prefer Spark 4.3 `DataFrame.zip()` over a self-join: no shuffle, no duplicate-key risk.

## Interview questions

1. What is the difference between `filter` and `where`?
2. Why must `&` conditions be wrapped in parentheses?
3. Are `select` and `filter` narrow or wide transformations?
4. What happens if you filter on a column that no longer exists after `select`?
5. How do you check for null values in a filter?

## Practice exercises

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

`select` chooses columns and `filter`/`where` chooses rows. They are narrow, cheap and appear in nearly every job. Combine conditions with `&`, `|` and `~`, always in parentheses, and filter before you drop the columns you need.

See also [Filter with multiple conditions using where](../../cookbook.html#a-008) — to combine several filter conditions on rows.
