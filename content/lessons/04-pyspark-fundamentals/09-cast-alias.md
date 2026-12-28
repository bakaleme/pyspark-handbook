---
title: cast and alias
summary: Convert column types and give expressions readable names.
minutes: 11
level: Beginner
tags: [pyspark, types, columns]
---

## What is it?

`cast(type)` converts a column's values to another type, and `alias(name)` renames the output of a column or expression. They are commonly used together in a `select`, for example `F.col("amount").cast("double").alias("amount")`.

## Example

An orders CSV arrives with `amount` as text and `order_date` as `"2024-01-15"`. Before computing monthly revenue, the pipeline casts them to `double` and `date`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"59.90" (string)</span><span class="flow-arrow">→ cast("double") →</span><span class="flow-box flow-box-accent">59.9 (double)</span></div>
  <div class="flow-row"><span class="flow-box">salary * 1.1</span><span class="flow-arrow">→ alias("raised") →</span><span class="flow-box flow-box-accent">raised</span></div>
  <figcaption>cast changes the value type; alias changes only the column name.</figcaption>
</figure>

`cast` converts each value to the target type. `alias` only changes the output name attached to that expression.

Spark 4.x runs in **ANSI mode by default**: an invalid `cast` raises an error instead of returning `null`. For one dirty column, use `try_cast` there so bad values become `null` while the rest stays strict:

```python
F.col("amount").try_cast("double")   # "N/A" -> NULL, "59.90" -> 59.9
```

Type strings include `string`, `int`, `long`, `double`, `decimal(10,2)`, `boolean`, `date` and `timestamp`. ANSI mode also makes arithmetic overflow visible in `ceil` and `floor`.

## Code

The orders data stores `amount` and `order_date` as strings, including one bad amount, `N/A`.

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

Expected output:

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

- **Casting to the wrong type.** `cast("int")` on `59.90` loses the decimals; use `double` or `decimal`.
- **Assuming bad values become null.** Under ANSI mode `cast` raises an error; use `try_cast` when `NULL` is right.
- **Disabling ANSI globally for one column.** That hides overflow and invalid-input errors everywhere else.
- **Comparing before casting.** `F.col("amount") > 100` on a string compares text or fails; cast first.

## Practice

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

`cast` changes a column's type and `alias` changes its name; together they turn raw text into typed, well-named columns. Cast early, cast once, and remember that Spark 4 runs in ANSI mode by default: use `cast` for values that must convert, and `try_cast` per dirty column when bad values should become `NULL` instead of failing the job.

See also [Convert types with cast](../../cookbook.html#b-005) — to convert column values to proper types.
