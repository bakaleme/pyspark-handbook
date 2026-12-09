---
title: col, lit and expr
summary: Build column expressions from names, constants and SQL strings.
minutes: 11
level: Beginner
tags: [pyspark, columns, expressions]
---

## What is it?

These three functions create `Column` objects, which is how the DataFrame API expresses computations:

- `F.col("name")` references an existing column.
- `F.lit(value)` turns a Python constant into a column expression.
- `F.expr("sql text")` parses a SQL expression into a column.

```python
F.col("salary")
F.lit(100)
F.expr("salary * 1.1")
```

## Why do we need it?

`select("salary")` accepts a plain string, but `select("salary" * 1.1)` does not mean what it looks like: Python repeats the string. To compute, you need a `Column` object. `col`, `lit` and `expr` are the three ways to get one, and they cover almost every expression you will write.

## A simple real-world example

A payroll job computes a monthly salary:

- `salary` comes from the data → `col`
- `12` is a constant → `lit` (or plain arithmetic)
- `salary / 12` is easy to read as SQL → `expr`

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"salary" (text)</span><span class="flow-arrow">→ col() →</span><span class="flow-box flow-box-accent">Column: salary</span></div>
  <div class="flow-row"><span class="flow-box">12 (int)</span><span class="flow-arrow">→ lit() →</span><span class="flow-box flow-box-accent">Column: 12</span></div>
  <div class="flow-row"><span class="flow-box">"salary / 12"</span><span class="flow-arrow">→ expr() →</span><span class="flow-box flow-box-accent">Column: (salary / 12)</span></div>
  <figcaption>All three produce the same kind of object: a lazy expression, not a value.</figcaption>
</figure>

A `Column` is not data. It is a small expression tree, such as "divide the column named salary by the literal 12". When you pass it to `select` or `withColumn`, Spark adds that tree to the logical plan. The optimizer then rewrites it, and the executors evaluate it row by row.


`col("address.city")` also reaches into a struct field. In `expr`, a dotted name means the same thing, but a column whose name literally contains a dot needs backticks.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.col("salary")
F.col("address.city")          # struct field
F.lit(0)
F.lit("unknown")
F.expr("salary * 1.1")
F.expr("upper(department)")

# Common combinations
df.select(F.col("name"), F.lit("active").alias("status"))
df.withColumn("raised", F.col("salary") * 1.1)
```

Arithmetic auto-converts numbers: `F.col("salary") * 1.1` works without `lit`. Use `lit` when a function requires a Column, or when you want the intent to be explicit.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Sales       | 90000
```

## Expected output

```output
+----+------+----+-------+
|name|  base|year|monthly|
+----+------+----+-------+
| Ada|120000|2026|10000.0|
|Bola| 90000|2026| 7500.0|
+----+------+----+-------+
```

## Common mistakes

- **Multiplying a string**: `"salary" * 1.1` fails, and `"salary" * 2` silently repeats the text. Use `F.col`.
- **Forgetting `lit`** where a Column is required, for example in `F.greatest`.
- **Mixing SQL and Python syntax inside `expr`**: use SQL operators (`=`, `and`) there, and Python operators outside.
- **Dotted names in `expr`**: `expr("my.column")` reads a struct field. Use backticks for a literal dotted name.
- **Referencing a column that was renamed earlier** in the same chain.
- **Assuming `col` returns data.** It returns an expression until an action runs.

## Performance tips

- `col`, `lit` and `expr` all become native expressions: no Python UDF overhead.
- Prefer `col` for simple references; `expr` is fine but harder for the optimizer to read in logs.
- Reuse a Column object in several expressions instead of rebuilding it.
- Avoid `expr` with a string built from untrusted input.

## Interview questions

1. What is the difference between a string and a `Column` in PySpark?
2. When do you need `F.lit`?
3. How does `F.expr` differ from `spark.sql`?
4. How do you reference a struct field?
5. Is a `Column` data or a plan?

## Practice exercises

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

`col` reads a column, `lit` creates a constant, and `expr` parses SQL. All three return lazy Column expressions that you feed into `select`, `filter` or `withColumn`. They are the building blocks of every DataFrame transformation.

See also [Reference columns with col](../../cookbook.html#b-001) — to reference columns explicitly in expressions.
