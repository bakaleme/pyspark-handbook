---
title: Numeric Functions
summary: Round, clamp and transform numbers with built-in math functions.
minutes: 11
level: Beginner
tags: [pyspark, numbers, math]
---

## What is it?

`pyspark.sql.functions` includes native math functions: `round`, `bround`, `ceil`, `floor`, `abs`, `sqrt`, `pow`, `exp`, `log`, `mod`, `greatest`, `least`, `signum` and more.

```python
F.round("amount", 2)
F.ceil("amount")
F.greatest("amount", F.lit(0))
```

## Why do we need it?

Prices need two decimals, percentages need safe division, scores need clamping to a range, and distances need a square root. Doing this in Python would pull data to the driver or require a slow UDF. Native math functions run on every executor and stay inside the optimizer.

## A simple real-world example

An orders table has amounts such as `59.94` and `20.26`. A report needs each amount rounded to one decimal, rounded up, rounded down, and clamped to a minimum of 50.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">20.26</span><span class="flow-arrow">→ ceil →</span><span class="flow-box">21</span></div>
  <div class="flow-row"><span class="flow-box">20.26</span><span class="flow-arrow">→ floor →</span><span class="flow-box">20</span></div>
  <div class="flow-row"><span class="flow-box">20.26</span><span class="flow-arrow">→ round(1) →</span><span class="flow-box flow-box-accent">20.3</span></div>
  <figcaption>Same value, three different rounding rules. Pick the one the business rule needs.</figcaption>
</figure>

A numeric function takes one or more Columns and returns a new Column. Spark evaluates it per row in the JVM. Some details:

- `round(x, n)` rounds to `n` decimal places using half-up rounding.
- `bround` uses banker's rounding (half to even).
- `ceil` rounds toward positive infinity, `floor` toward negative infinity.
- `greatest`/`least` compare across columns row by row.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.round("amount", 2)              # half-up
F.bround("amount", 2)             # half-even
F.ceil("amount")
F.floor("amount")
F.abs("amount")
F.sqrt("amount")
F.pow("amount", F.lit(2))
F.exp("x")
F.log("x")                        # natural log
F.log10("x")
F.mod("id", 2)
F.greatest("a", "b")
F.least("a", "b")
F.signum("amount")
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", 59.94), ("O-2", 120.0), ("O-3", 20.26)],
    ["order_id", "amount"],
)
result = orders.select(
    "order_id", "amount",
    F.round("amount", 1).alias("rounded"),
    F.ceil("amount").alias("ceiling"),
    F.floor("amount").alias("floor"),
    F.greatest("amount", F.lit(50.0)).alias("at_least_50"),
)
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three orders with decimal amounts. |
| 7 | Starts the projection. |
| 8 | Keeps the two original columns. |
| 9 | Rounds the amount to one decimal. |
| 10 | Rounds up to the next integer. |
| 11 | Rounds down to the previous integer. |
| 12 | Returns the larger of the amount and 50.0. |
| 13 | Closes the projection. |
| 14 | Shows the result. |

## Sample input

```text
order_id | amount
O-1      | 59.94
O-2      | 120.00
O-3      | 20.26
```

## Expected output

```output
+--------+------+-------+-------+-----+----------+
|order_id|amount|rounded|ceiling|floor|at_least_50|
+--------+------+-------+-------+-----+----------+
|     O-1| 59.94|   59.9|     60|   59|     59.94|
|     O-2| 120.0|  120.0|    120|  120|     120.0|
|     O-3| 20.26|   20.3|     21|   20|      50.0|
+--------+------+-------+-------+-----+----------+
```

## Common mistakes

- **Using `double` for money**: floating-point errors creep into sums. Use `decimal(10,2)` when cents must be exact.
- **Confusing `round` and `bround`**: `round(2.5)` is 3, `bround(2.5)` is 2.
- **Assuming `ceil`/`floor` behave like `int()`**: for negatives, `floor(-1.2) = -2` and `ceil(-1.2) = -1`.
- **Dividing without guarding**: under Spark 4 ANSI mode, division by zero raises an error. Use a `when` guard.
- **Mixing int and double**: integer arithmetic can truncate. Cast to `double` first.
- **Ignoring nulls**: most math functions return null for a null input.

## Performance tips

- These functions are native: no UDF serialization.
- Round only at the end, not at every step, to avoid accumulating error.
- Clamp with `greatest`/`least` instead of a `when` chain.
- Guard division with `F.when(F.col("d") != 0, F.col("n") / F.col("d"))`.
- Use `decimal` for financial arithmetic and `double` for statistics.

## Interview questions

1. What is the difference between `round` and `bround`?
2. How do `ceil` and `floor` behave for negative numbers?
3. How do you avoid division by zero in Spark 4?
4. When should you use `decimal` instead of `double`?
5. How do you get the larger of two columns per row?

## Practice exercises

```quiz
{
  "question": "What is floor(-1.2)?",
  "options": ["-1", "-2", "1", "2"],
  "answer": 1,
  "explanation": "floor rounds toward negative infinity, so -1.2 becomes -2. ceil would give -1."
}
```

```exercise
{
  "title": "Discounted price",
  "prompt": "Add a column discounted equal to amount times 0.9, rounded to 2 decimals, and a column max_price equal to the greater of amount and 100.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = orders.select(\n    \"order_id\",\n    \"amount\",\n    F.round(F.col(\"amount\") * 0.9, 2).alias(\"discounted\"),\n    F.greatest(\"amount\", F.lit(100.0)).alias(\"max_price\"),\n)",
  "explanation": "round limits the result to two decimals; greatest picks the larger value row by row."
}
```

## Summary

Native math functions handle rounding, bounds and transformations without leaving the JVM. Choose the rounding rule deliberately, guard divisions, and prefer `decimal` when money must be exact.

See also [Numeric operations and rounding](../../cookbook.html#b-017) — to round and compute with numeric columns.
