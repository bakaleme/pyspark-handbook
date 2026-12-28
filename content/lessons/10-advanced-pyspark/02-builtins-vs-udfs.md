---
title: Built-in Functions vs UDFs
summary: Translate common Python logic into Spark's native functions for speed and optimizability.
minutes: 14
level: Advanced
tags: [spark, advanced, builtins, udf, optimization, functions]
---

## What is it?

Spark ships with hundreds of **built-in functions** in `pyspark.sql.functions`. They run inside the JVM as Catalyst expressions. A **UDF** runs arbitrary Python in a worker process.

## Example

A support team wants to normalize ticket text: trim spaces, lowercase, replace multiple spaces, and extract the year from a timestamp. `F.regexp_replace(F.lower(F.trim("text")), r"\s+", " ")` and `F.year(F.to_timestamp("created_at"))` do it in one line each, while a Python UDF would do the same work row by row with much more overhead.

## How it works

```text
built-in:  expression ──▶ Catalyst rule ──▶ optimized plan ──▶ JVM codegen
UDF:       expression ──▶ Python worker ──▶ serialize rows ──▶ opaque result
                                          (no pushdown, no codegen)
```

- A built-in is part of the plan; the optimizer can move, merge or simplify it.
- A UDF appears as `PythonUDF` in the plan, and nothing crosses it, so a filter inside a UDF cannot be pushed to the source.
- A pandas UDF is faster than a row UDF but still opaque to Catalyst.
- Spark 4.3's experimental transpilation (`spark.sql.experimental.optimizer.transpilePyUDFs=true`, ANSI mode on) compiles simple scalar UDFs into native Catalyst expressions, but built-ins remain preferred.

## Code

The input is two rows with messy names, ISO date strings and a null amount.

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

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions under the `F` namespace. |
| 3-6 | Builds a two-row DataFrame with messy names, ISO date strings and a null amount. |
| 8 | Comment: everything below uses built-ins only, no Python UDF. |
| 9-14 | Chains four `withColumn` calls on the DataFrame. |
| 10 | Trims, lowercases and collapses repeated spaces in one expression. |
| 11 | Parses the ISO date string into a real date. |
| 12 | Rounds to 2 decimals and replaces null with 0.0. |
| 13 | Computes whole days between today and each order date. |
| 15 | Runs the job and prints the result. |

Expected output:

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
- **A UDF for nulls or dates**: use `coalesce`, `when`, `to_date`, `datediff`.
- **Hiding a filter inside a UDF**: pushdown is lost.
- **`from pyspark.sql.functions import *`**: it shadows Python's `sum`, `min`, `max`, `round` and `abs`. Use `from pyspark.sql import functions as F`.

## Practice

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

Check for a built-in before writing a UDF. Built-ins are optimized, code-generated and pushdown-friendly; UDFs are opaque and slow per row. Compose native functions for strings, nulls, dates, numbers, arrays and JSON whenever possible.

See also [Built-in function vs UDF](../../cookbook.html#l-004).
