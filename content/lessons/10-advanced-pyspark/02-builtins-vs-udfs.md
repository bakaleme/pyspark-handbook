---
title: Built-in Functions vs UDFs
summary: Translate common Python logic into Spark's native functions for speed and optimizability.
minutes: 14
level: Advanced
tags: [spark, advanced, builtins, udf, optimization, functions]
---

## What is it?

Spark ships with hundreds of **built-in functions** in `pyspark.sql.functions`.
They run inside the JVM as Catalyst expressions. A **UDF** runs arbitrary Python in a
worker process.

```python
# built-in
df.withColumn("name", F.lower(F.trim("name")))

# UDF
clean = F.udf(lambda s: s.strip().lower(), "string")
df.withColumn("name", clean("name"))
```

Both produce the same value. The cost is very different.

> **Warning — never use `from pyspark.sql.functions import *`.** Older YouTube and
> Databricks tutorials do this constantly. It silently shadows Python's built-in
> `sum()`, `min()`, `max()`, `round()` and `abs()` with Spark `Column` versions, causing
> baffling bugs like `TypeError` on plain Python lists. Always use the explicit
> namespace: `from pyspark.sql import functions as F`.

## Why do we need it?

Built-ins are faster and smarter:

- Catalyst can optimize them, push them down and fold constants.
- Whole-stage codegen compiles them with the rest of the query.
- No per-row Python serialization.
- They behave the same in SQL and DataFrames.

A UDF is a black box. Before writing one, check whether a built-in already does the job.

## A simple real-world example

A support team wants to normalize ticket text: trim spaces, lowercase, replace multiple
spaces, and extract the year from a timestamp.

```python
F.regexp_replace(F.lower(F.trim("text")), r"\s+", " ")
F.year(F.to_timestamp("created_at"))
```

Both are one-liners with built-ins. A Python UDF would do the same work row by row with
much more overhead.

## How it works

```text
built-in:  expression ──▶ Catalyst rule ──▶ optimized plan ──▶ JVM codegen
UDF:       expression ──▶ Python worker ──▶ serialize rows ──▶ opaque result
                                          (no pushdown, no codegen)
```

- A built-in is part of the plan. The optimizer can move, merge or simplify it.
- A UDF appears as `PythonUDF` in the plan. Nothing crosses it.
- A filter inside a UDF cannot be pushed to the source.
- A pandas UDF is faster than a row UDF but still opaque to Catalyst.
- Spark 4.3's experimental transpilation
  (`spark.sql.experimental.optimizer.transpilePyUDFs=true`, ANSI mode on) compiles
  *simple* scalar Python UDFs into native Catalyst expressions — a useful safety net
  for trivial functions. It is experimental and covers only simple expressions, so
  built-ins remain strongly preferred.

## PySpark syntax

```python
from pyspark.sql import functions as F

# strings
F.trim("name"), F.lower("name"), F.regexp_replace("text", r"\s+", " ")
F.split("tags", ","), F.concat_ws("-", "a", "b"), F.length("name")

# nulls
F.coalesce("amount", F.lit(0)), F.when(F.col("amount").isNull(), 0).otherwise(F.col("amount"))

# dates
F.to_date("date_str", "yyyy-MM-dd"), F.year("order_date"), F.datediff(F.current_date(), "order_date")

# numbers
F.round("amount", 2), F.abs("delta"), F.greatest("a", "b"), F.least("a", "b")

# arrays and JSON
F.size("items"), F.array_contains("tags", "vip"), F.from_json("payload", schema)
```

## Commonly used code

```python
from pyspark.sql import functions as F

df = spark.createDataFrame(
    [("  Ada  Lovelace ", "2024-01-15", 10.456), ("  Grace Hopper", "2024-02-01", None)],
    ["name", "order_date", "amount"],
)

# built-ins only
result = (
    df.withColumn("name", F.regexp_replace(F.lower(F.trim("name")), r"\s+", " "))
      .withColumn("order_date", F.to_date("order_date"))
      .withColumn("amount", F.coalesce(F.round("amount", 2), F.lit(0.0)))
      .withColumn("days_ago", F.datediff(F.current_date(), F.col("order_date")))
)
result.show(truncate=False)
```

## Line-by-line explanation

Lines refer to the "Commonly used code" block above.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions under the `F` namespace — never `import *`, which shadows Python built-ins. |
| 3–6 | Builds a two-row DataFrame with messy names, ISO date strings and a null amount. |
| 8 | Comment: everything below uses built-ins only, no Python UDF. |
| 9–13 | Chains four `withColumn` calls on the DataFrame. |
| 10 | Trims, lowercases and collapses repeated spaces in one expression. |
| 11 | Parses the ISO date string into a real date. |
| 12 | Rounds to 2 decimals and replaces null with 0.0. |
| 13 | Computes whole days between today and each order date. |
| 15 | Runs the job and prints the result. |

## Sample input

```text
name              | order_date | amount
"  Ada  Lovelace "| 2024-01-15 | 10.456
"  Grace Hopper" | 2024-02-01 | null
```

## Expected output

```output
+-------------+----------+------+--------+
|name         |order_date|amount|days_ago|
+-------------+----------+------+--------+
|ada lovelace |2024-01-15|10.46 |...     |
|grace hopper |2024-02-01|0.0   |...     |
+-------------+----------+------+--------+
```

## Common mistakes

- **A UDF for simple string math**: `trim`, `lower`, `regexp_replace` already exist.
- **A UDF for nulls**: use `coalesce` or `when`.
- **A UDF for dates**: use `to_date`, `date_add`, `datediff`, `date_trunc`.
- **A UDF to parse JSON**: use `from_json` with a schema.
- **Hiding a filter inside a UDF**: pushdown is lost.
- **Reimplementing `explode`, `size` or `array_contains` in Python**: slower and riskier.
- **Assuming a pandas UDF is always fast**: it still crosses the JVM/Python boundary.
- **`from pyspark.sql.functions import *`**: shadows Python's `sum`, `min`, `max`,
  `round` and `abs`. Use `from pyspark.sql import functions as F` instead.
- **Relying on UDF transpilation**: Spark 4.3 `transpilePyUDFs` is experimental and
  only lowers simple expressions; write built-ins and keep the optimizer in control.

## Performance tips

- Search the `pyspark.sql.functions` docs before writing a UDF.
- Compose built-ins: Catalyst optimizes the whole expression tree.
- Use `when`/`otherwise` instead of a Python branch.
- Use `from_json` with an explicit schema instead of a Python parser.
- If a UDF is unavoidable, prefer a pandas UDF and limit how many columns it touches.
- Treat Spark 4.3 UDF transpilation (`transpilePyUDFs`) as a safety net for trivial
  scalar functions only — built-ins remain strongly preferred.

## Interview questions

1. Why are built-in functions faster than Python UDFs?
2. What does it mean that a UDF is a black box for Catalyst?
3. Which built-ins replace common string-cleaning UDFs?
4. How do you parse JSON without a UDF?
5. When is a UDF still the right choice? When no built-in expresses the logic and the
   logic truly needs Python — declared return type, batch/vectorized where possible.
6. Why never write `from pyspark.sql.functions import *`? It shadows Python's `sum`,
   `min`, `max`, `round` and `abs`, causing baffling bugs. Use `functions as F`.
7. Does Spark 4.3 transpilation make UDFs as good as built-ins? No — it is experimental,
   covers only simple scalar expressions, and built-ins stay preferred.

## Practice exercises

```quiz
{
  "question": "Which built-in replaces a UDF that trims and lowercases a name?",
  "options": ["concat", "lower(trim(name))", "coalesce", "explode"],
  "answer": 1,
  "explanation": "trim removes outer spaces and lower changes case; both compose into one Catalyst expression."
}
```

```exercise
{
  "title": "Remove a UDF",
  "prompt": "Replace the UDF that replaces spaces with dots and uppercases the result using built-ins.",
  "starter": "f = F.udf(lambda s: s.replace(\" \", \".\").upper(), \"string\")\ndf.withColumn(\"code\", f(\"name\"))",
  "solution": "df.withColumn(\"code\", F.upper(F.regexp_replace(\"name\", \" \", \".\")))",
  "explanation": "regexp_replace and upper are native expressions that Catalyst can optimize."
}
```

## Summary

Check for a built-in before writing a UDF. Built-ins are optimized, code-generated and
pushdown-friendly; UDFs are opaque and slow per row. Compose native functions for
strings, nulls, dates, numbers, arrays and JSON whenever possible.

See also [Built-in function vs UDF](../../cookbook.html#l-004) — to compare a built-in function against a UDF.
