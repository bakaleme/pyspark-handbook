---
title: cast and alias
summary: Convert column types and give expressions readable names.
minutes: 11
level: Beginner
tags: [pyspark, types, columns]
---

## What is it?

- `cast(type)` converts a column's values to another type.
- `alias(name)` renames the output of a column or expression.

```python
F.col("amount").cast("double").alias("amount")
```

Both are commonly used together in a `select`.

## Why do we need it?

Files often store numbers and dates as text. `"59.90"` is a string: you cannot sum it. Casting makes arithmetic and date functions work. Aliasing keeps output names clean, especially after an expression such as `salary * 1.1`, which otherwise gets an ugly generated name.

## A simple real-world example

An orders CSV arrives with `amount` as text and `order_date` as `"2024-01-15"`. Before computing monthly revenue, the pipeline casts them to `double` and `date`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"59.90" (string)</span><span class="flow-arrow">→ cast("double") →</span><span class="flow-box flow-box-accent">59.9 (double)</span></div>
  <div class="flow-row"><span class="flow-box">salary * 1.1</span><span class="flow-arrow">→ alias("raised") →</span><span class="flow-box flow-box-accent">raised</span></div>
  <figcaption>cast changes the value type; alias changes only the column name.</figcaption>
</figure>

`cast` is a projection: for each value, Spark converts it to the target type. `alias` only changes the output name attached to that expression.


What happens when a value cannot be converted? Spark 4.x runs in **ANSI mode by default** (`spark.sql.ansi.enabled=true`): an invalid `cast` raises an error and fails the job, instead of silently returning `null` as older tutorials assume.

For one dirty column, do **not** disable ANSI globally just to silence it — that removes overflow and invalid-input checks everywhere else. Use `try_cast` on that column only: bad values become `null`, good values convert normally, and the rest of the job stays strict:

```python
F.col("amount").try_cast("double")   # "N/A" -> NULL, "59.90" -> 59.9
```

ANSI mode also makes arithmetic overflow visible: in Spark 4.3, `ceil` and `floor` can raise overflow errors (for example `F.ceil(F.lit(9.223372036854776e18))`) instead of silently wrapping to a wrong value. Treat an overflow error as a data problem to fix, not as noise to disable.

## PySpark syntax

```python
from pyspark.sql import functions as F
from pyspark.sql.types import DoubleType, DateType

F.col("amount").cast("double")
F.col("amount").cast(DoubleType())
F.col("order_date").cast(DateType())

# Spark 4.3 / ANSI mode: dirty strings become NULL instead of failing the job.
# Prefer this per column over disabling ANSI globally.
F.col("amount").try_cast("double")
F.col("amount").try_cast(DoubleType())
F.col("order_date").try_cast("date")

F.col("name").alias("employee_name")
(F.col("salary") * 1.1).alias("raised")
```

Type strings: `string`, `int`, `long`, `double`, `decimal(10,2)`, `boolean`, `date`, `timestamp`.

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", "59.90", "2024-01-15"), ("O-2", "120.00", "2024-02-01"), ("O-3", "N/A", "2024-03-01")],
    ["order_id", "amount", "order_date"],
)
clean = orders.select(
    F.col("order_id"),
    F.col("amount").try_cast("double").alias("amount"),
    F.col("order_date").cast("date").alias("order_date"),
)
clean.printSchema()
clean.show()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Builds a DataFrame where `amount` and `order_date` are strings, including one dirty amount `"N/A"`. |
| 7 | Starts the projection. |
| 8 | Keeps `order_id` unchanged. |
| 9 | Converts `amount` to double with `try_cast`, so `"N/A"` becomes `NULL` instead of failing under ANSI mode, and keeps the name `amount`. |
| 10 | Converts `order_date` to date and keeps the name `order_date`. |
| 11 | Closes the projection. |
| 12 | Prints the new schema. |
| 13 | Shows the rows. |

## Sample input

```text
order_id | amount | order_date
O-1      | 59.90  | 2024-01-15
O-2      | 120.00 | 2024-02-01
O-3      | N/A    | 2024-03-01

(all values stored as strings; "N/A" cannot be a double)
```

## Expected output

```output
root
 |-- order_id: string (nullable = true)
 |-- amount: double (nullable = true)
 |-- order_date: date (nullable = true)

+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|     O-1|  59.9|2024-01-15|
|     O-2| 120.0|2024-02-01|
|     O-3|  NULL|2024-03-01|
+--------+------+----------+
```

## Common mistakes

- **Casting to the wrong type.** `cast("int")` on `59.90` loses the decimals. Use `double` or `decimal`.
- **Assuming bad values become null.** In Spark 4's default ANSI mode, `cast` on a bad value raises an error instead. Use `try_cast` on that column when `NULL` is the right handling.
- **Disabling ANSI globally to silence one column.** Setting `spark.sql.ansi.enabled=false` also hides overflow and invalid-input errors everywhere else. Fix the column with `try_cast` instead.
- **Ignoring `ceil`/`floor` overflow.** Under ANSI mode these can raise overflow errors near the top of the target range; check the input range instead of expecting silent wrapping.
- **Comparing before casting.** `F.col("amount") > 100` on a string compares text or fails. Cast first.
- **Aliasing before an operation.** `F.col("x").alias("y") + 1` works, but later references to `x` fail. Alias at the end of the expression.
- **Duplicate aliases.** Two columns named `amount` make later references ambiguous.
- **Using spaces in aliases** and then forgetting backticks when referencing them.

## Performance tips

- Cast once and reuse the column; repeated casts add projections.
- Cast before filtering so the predicate uses native types and can be pushed down.
- Prefer columnar formats (Parquet) that store types, so no cast is needed on read.
- Use `decimal` for money when exact cents matter, not `double`.
- Avoid casting in a Python UDF; built-in `cast` runs in the JVM.
- Use `try_cast` only on the dirty column(s). It costs the same conversion for good values, and keeps ANSI checks strict everywhere else.

## Interview questions

1. What is the difference between `cast` and `alias`?
2. What happens when a cast fails in Spark 4?
3. How do you convert a string column to a date?
4. Why can casting before filtering improve performance?
5. When would you use `decimal` instead of `double`?
6. In Spark 4, when do you use `cast` vs `try_cast`, and why not just turn ANSI mode off?
7. What can go wrong with `ceil` or `floor` on very large values under ANSI mode?

## Practice exercises

```quiz
{
  "question": "What does F.col(\"amount\").cast(\"double\").alias(\"total\") return?",
  "options": [
    "The original string column renamed to total",
    "A double column named total",
    "Two columns: amount and total",
    "An error, because alias cannot follow cast"
  ],
  "answer": 1,
  "explanation": "cast converts the values to double, then alias names the resulting expression total. The original amount column is not modified."
}
```

```exercise
{
  "title": "Type-safe revenue",
  "prompt": "From orders with string columns amount and order_date, select order_id, amount cast to double as order_amount, and order_date cast to date.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = orders.select(\n    F.col(\"order_id\"),\n    F.col(\"amount\").cast(\"double\").alias(\"order_amount\"),\n    F.col(\"order_date\").cast(\"date\").alias(\"order_date\"),\n)",
  "explanation": "Casting makes arithmetic and date functions valid; aliasing gives the converted column a clear name."
}
```

## Summary

`cast` changes a column's type and `alias` changes its name. Together they turn raw text into typed, well-named columns. Cast early, cast once, and remember that Spark 4 runs in ANSI mode by default: use `cast` for values that must convert, and `try_cast` per dirty column when bad values should become `NULL` instead of failing the job.

See also [Convert types with cast](../../cookbook.html#b-005) — to convert column values to proper types.
