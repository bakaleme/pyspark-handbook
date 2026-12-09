---
title: Duplicate Columns
summary: Resolve ambiguous column names after joins with aliases and renaming.
minutes: 11
level: Intermediate
tags: [pyspark, joins, columns]
---

## What is it?

After a join, the result can contain two columns with the same name, for example `employees.name` and `departments.name`. Spark allows this in the schema, but a plain reference like `select("name")` becomes ambiguous and fails with an `AnalysisException`.

```python
joined.select("name")            # ambiguous: which name?
joined.select("employees.name")  # clear
```

## Why do we need it?

Joins are where duplicate names appear. Ignoring the problem leads to confusing errors or, worse, silently dropping one of the columns with `drop("name")`. Clear aliasing keeps reports readable and prevents bugs in long pipelines.

## A simple real-world example

An employees table and a departments table both have a `name` column. A report wants both: employee name and department name. They must be renamed to `employee_name` and `department_name`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">employees: id, name, dept_id</span><span class="flow-arrow">join on dept_id →</span><span class="flow-box">departments: dept_id, name</span></div>
  <div class="flow-row"><span class="flow-box">result: id, name, dept_id, name</span><span class="flow-arrow">→ select qualifiers/aliases →</span><span class="flow-box flow-box-accent">id, employee_name, dept_id, department_name</span></div>
  <figcaption>Joining on a key merges only that key; other equal names survive twice.</figcaption>
</figure>

- When you join with `on="key"`, the key column is merged and appears once.
- Every other column from both sides is kept, even if names collide.
- A name reference is ambiguous if more than one column matches.
- You can disambiguate with a table qualifier (`employees.name`), by aliasing, or by dropping/renaming before the join.

## PySpark syntax

```python
from pyspark.sql import functions as F

joined = employees.join(departments, "dept_id")

joined.select("name")                       # fails: ambiguous
joined.select("employees.name")             # qualified string
joined.select(F.col("employees.name"))      # qualified Column
joined.select(F.col("departments.name"))

# Rename before or after
joined.select(
    F.col("employees.name").alias("employee_name"),
    F.col("departments.name").alias("department_name"),
)

# Rename one side before joining
employees.withColumnRenamed("name", "employee_name").join(departments, "dept_id")
```

## Commonly used code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", 10), (2, "Bola", 20)],
    ["id", "name", "dept_id"],
)
departments = spark.createDataFrame(
    [(10, "Engineering"), (20, "Sales")],
    ["dept_id", "name"],
)
joined = employees.join(departments, "dept_id")
joined.select(
    F.col("employees.name").alias("employee_name"),
    F.col("departments.name").alias("department_name"),
).show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two employees with a department id. |
| 7-10 | Creates two departments; both tables have a `name`. |
| 11 | Joins on `dept_id`; both `name` columns survive. |
| 12 | Starts the projection. |
| 13 | Uses the table qualifier and renames the employee name. |
| 14 | Uses the other qualifier and renames the department name. |
| 15 | Shows two clearly named columns. |

## Sample input

```text
employees                     departments
id | name | dept_id           dept_id | name
1  | Ada  | 10                10      | Engineering
2  | Bola | 20                20      | Sales
```

## Expected output

```output
+-------------+---------------+
|employee_name|department_name|
+-------------+---------------+
|          Ada|    Engineering|
|         Bola|          Sales|
+-------------+---------------+
```

## Common mistakes

- **`select("name")` after the join**: ambiguous, it raises an error.
- **`drop("name")`**: removes every column with that name, not just one. Rename first.
- **Self join without aliases**: qualifiers cannot distinguish the two sides.
- **Aliasing the joined DataFrame and thinking the inner qualifiers disappear**: reference the original table names.
- **Assuming joining on a key list keeps only one copy of every same-named column**: only the key columns are merged.
- **Case differences**: Spark's default resolution is case-insensitive for column names, which can create surprises.

## Performance tips

- Select and rename early: fewer columns move through the shuffle.
- Avoid `select("*")` after joins; it drags every duplicate along.
- Rename before a join when the names are known, so downstream code is simple.
- Column pruning works better with clear, unique names.

## Interview questions

1. Why do duplicate column names appear after a join?
2. How do you reference one of two same-named columns?
3. What does `drop("name")` do when two columns share the name?
4. How does joining on a key list differ from joining on a condition?
5. How would you avoid duplicates when joining a table to itself?

## Practice exercises

```quiz
{
  "question": "After joining two DataFrames that both have a column named name (join key is dept_id), what does joined.select(\"name\") do?",
  "options": ["Returns both columns", "Returns the first one", "Raises an AnalysisException for ambiguity", "Returns null"],
  "answer": 2,
  "explanation": "Two matching columns make the reference ambiguous. Qualify it with a table name or alias."
}
```

```exercise
{
  "title": "Disambiguate a self join",
  "prompt": "Join employees to itself on manager_id = id, then select the employee name and the manager name as employee and manager.",
  "starter": "joined = employees.alias(\"e\").join(employees.alias(\"m\"), F.col(\"e.manager_id\") == F.col(\"m.id\"))\nresult = joined.select(",
  "solution": "joined = employees.alias(\"e\").join(employees.alias(\"m\"), F.col(\"e.manager_id\") == F.col(\"m.id\"))\nresult = joined.select(\n    F.col(\"e.name\").alias(\"employee\"),\n    F.col(\"m.name\").alias(\"manager\"),\n)",
  "explanation": "Aliases give each side a qualifier, so the two name columns can be selected and renamed separately."
}
```

## Summary

Joins keep every non-key column, so equal names can appear twice. Qualify with table aliases, rename with `alias`, and never `drop` a duplicated name unless you mean to remove both. Clean names early keep pipelines readable.

See also [Handle duplicate columns after a join](../../cookbook.html#e-012) — to handle duplicate columns after a join.
