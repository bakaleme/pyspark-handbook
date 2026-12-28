---
title: Duplicate Columns
summary: Resolve ambiguous column names after joins with aliases and renaming.
minutes: 11
level: Intermediate
tags: [pyspark, joins, columns]
---

## What is it?

After a join, the result can contain two columns with the same name, for example `employees.name` and `departments.name`. Spark allows this in the schema, but a plain reference like `select("name")` becomes ambiguous and raises an `AnalysisException`.

## Example

An employees table and a departments table both have a `name` column. A report wants both: the employee name and the department name. They must be qualified and renamed to `employee_name` and `department_name`.

## How it works

- Joining with `on="key"` merges the key column, so it appears once.
- Every other column from both sides is kept, even when names collide.
- A name reference is ambiguous when more than one column matches.
- Disambiguate with a table qualifier (`employees.name`), by aliasing, or by renaming or dropping before the join.

## Code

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

Expected output:

```output
+-------------+---------------+
|employee_name|department_name|
+-------------+---------------+
|          Ada|    Engineering|
|         Bola|          Sales|
+-------------+---------------+
```

## Common mistakes

- **`select("name")` after the join.** It is ambiguous and raises an error.
- **`drop("name")`.** It removes every column with that name, not just one. Rename first.
- **A self join without aliases.** There are no qualifiers to tell the two sides apart.
- **Assuming a key list merges every same-named column.** Only the key columns are merged.

## Practice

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

Joins keep every non-key column, so equal names can appear twice. Qualify with table aliases and rename with `alias`; never `drop` a duplicated name unless you mean to remove both.

See also [Handle duplicate columns after a join](../../cookbook.html#e-012) — to handle duplicate columns after a join.
