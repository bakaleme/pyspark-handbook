---
title: col, lit and expr
summary: Build column expressions from names, constants and SQL strings.
minutes: 11
level: Beginner
tags: [pyspark, columns, expressions]
---

## What is it?

These three functions create `Column` objects, which is how the DataFrame API expresses computations. `F.col("name")` references an existing column, `F.lit(value)` turns a Python constant into a column expression, and `F.expr("sql text")` parses a SQL expression into a column.

## Example

A payroll job computes a monthly salary. `salary` comes from the data with `col`, `12` is a constant that can use `lit`, and `salary / 12` reads easily as SQL with `expr`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"salary" (text)</span><span class="flow-arrow">→ col() →</span><span class="flow-box flow-box-accent">Column: salary</span></div>
  <div class="flow-row"><span class="flow-box">12 (int)</span><span class="flow-arrow">→ lit() →</span><span class="flow-box flow-box-accent">Column: 12</span></div>
  <div class="flow-row"><span class="flow-box">"salary / 12"</span><span class="flow-arrow">→ expr() →</span><span class="flow-box flow-box-accent">Column: (salary / 12)</span></div>
  <figcaption>All three produce the same kind of object: a lazy expression, not a value.</figcaption>
</figure>

A `Column` is not data. It is a small expression tree, such as "divide the column named salary by the literal 12". When you pass it to `select` or `withColumn`, Spark adds that tree to the logical plan; the optimizer rewrites it and executors evaluate it row by row.

`col("address.city")` reaches into a struct field, and `expr` treats a dotted name the same way; a column whose name literally contains a dot needs backticks. Arithmetic auto-converts numbers, so `F.col("salary") * 1.1` works without `lit`; use `lit` when a function requires a Column.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000)],
    ["id", "name", "department", "salary"],
)
result = employees.select(
    F.col("name"),
    F.col("salary").alias("base"),
    F.lit("2026").alias("year"),
    F.expr("salary / 12").alias("monthly"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates the employees DataFrame. |
| 7 | Starts the projection. |
| 8 | References the `name` column. |
| 9 | References `salary` and renames the output to `base`. |
| 10 | Creates a constant column containing the text `2026`. |
| 11 | Parses the SQL expression `salary / 12` and names it `monthly`. |
| 12 | Closes the projection. |
| 13 | Shows the result. |

Expected output:

```output
+----+------+----+-------+
|name|  base|year|monthly|
+----+------+----+-------+
| Ada|120000|2026|10000.0|
|Bola| 90000|2026| 7500.0|
+----+------+----+-------+
```

## Common mistakes

- **Multiplying a string.** `"salary" * 1.1` fails and `"salary" * 2` silently repeats the text; use `F.col`.
- **Forgetting `lit`.** Some functions require a Column, such as `F.greatest`.
- **Mixing SQL and Python syntax inside `expr`.** Use SQL operators (`=`, `and`) inside `expr` and Python operators outside.
- **Dotted names in `expr`.** `expr("my.column")` reads a struct field; use backticks for a literal dotted name.

## Practice

```quiz
{
  "question": "Which expression creates a constant column with the text \"new\"?",
  "options": ["F.col(\"new\")", "F.lit(\"new\")", "F.expr(new)", "\"new\""],
  "answer": 1,
  "explanation": "lit wraps a Python value as a Column. col(\"new\") would look for a column named new, and expr needs a valid SQL string."
}
```

```exercise
{
  "title": "Raise by a fixed amount",
  "prompt": "Select name, salary, and salary + 5000 as new_salary using lit for the constant.",
  "starter": "from pyspark.sql import functions as F\n\nresult = employees.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = employees.select(\n    F.col(\"name\"),\n    F.col(\"salary\"),\n    (F.col(\"salary\") + F.lit(5000)).alias(\"new_salary\"),\n)",
  "explanation": "lit(5000) makes the constant a Column so it can be added to another Column; alias names the result."
}
```

## Summary

`col` reads a column, `lit` creates a constant, and `expr` parses SQL. All three return lazy Column expressions that you feed into `select`, `filter` or `withColumn`.

See also [Reference columns with col](../../cookbook.html#b-001) — to reference columns explicitly in expressions.
