---
title: withColumn and withColumnRenamed
summary: Add, replace and rename columns without leaving the DataFrame API.
minutes: 12
level: Beginner
tags: [pyspark, dataframe, columns]
---

## What is it?

- `withColumn(name, column)` returns a new DataFrame with one column added, or replaced if the name already exists.
- `withColumnRenamed(old_name, new_name)` returns a new DataFrame with one column renamed.
- **PySpark 4.3 recommended:** `withColumns({name: column, ...})` adds/replaces several
  columns in one call, and `withColumnsRenamed({old: new, ...})` renames several at once.
  Prefer these over chaining many `.withColumn()` calls: each chained call adds another
  projection layer, which bloats the Catalyst plan. One `withColumns({...})` call is one
  clean projection.

```python
df.withColumn("bonus", F.col("salary") * 0.1)
df.withColumnRenamed("salary", "base_salary")
```

## Why do we need it?

Raw data rarely has the shape you need. You compute new columns (tax, total, bonus), fix names (`emp_name` → `name`), and replace bad values. These methods let you do it step by step, and each step returns a new DataFrame you can inspect.

## A simple real-world example

A payroll job receives employees with a `salary` column. It must:

- rename `salary` to `base_salary`,
- add a 10% bonus,
- add `total_pay = base_salary + bonus`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">id, name, salary</span><span class="flow-arrow">→ withColumnRenamed →</span><span class="flow-box">id, name, base_salary</span></div>
  <div class="flow-row"><span class="flow-box">id, name, base_salary</span><span class="flow-arrow">→ withColumn →</span><span class="flow-box flow-box-accent">id, name, base_salary, bonus</span></div>
  <figcaption>Each call wraps the previous DataFrame in a new projection. Chaining is fine for a few columns; a single select is better for many.</figcaption>
</figure>

`withColumn` adds a projection to the logical plan. It does not touch the data yet.


Key rules:

1. Same name means replace, not duplicate.
2. A later call can use a column created by an earlier call.
3. Renaming is metadata-only and cheap.
4. Nothing runs until an action.

## PySpark syntax

```python
from pyspark.sql import functions as F

# Add or replace one column
df.withColumn("bonus", F.col("salary") * 0.10)

# Recommended in PySpark 4.3: add/replace several columns in ONE projection.
# Chaining many .withColumn() calls stacks projections and bloats the Catalyst plan.
df.withColumns({
    "bonus": F.round(F.col("salary") * 0.10, 2),
    "level": F.lit("junior"),
})

# Modify a column in place: same name replaces it (here, collapse extra spaces in name)
df.withColumns({"name": F.regexp_replace(F.col("name"), r"\s+", " ")})

# Rename one column, or many at once with the dict form
df.withColumnRenamed("salary", "base_salary")
df.withColumnsRenamed({"salary": "base_salary", "emp_name": "name"})

# Remove
df.drop("bonus")
```

## Commonly used code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000)],
    ["id", "name", "department", "salary"],
)

result = (
    employees
    .withColumnsRenamed({"salary": "base_salary"})
    .withColumns({
        "bonus": F.round(F.col("base_salary") * 0.10, 2),
        "total_pay": F.col("base_salary") + F.col("bonus"),
    })
)
result.show()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates the employees DataFrame. |
| 8 | Starts the chain. |
| 9 | Begins with the original data. |
| 10 | Renames `salary` to `base_salary` with one dict call; the old name no longer exists afterwards. |
| 11 | Adds two columns in a single projection instead of two chained `withColumn` calls. |
| 12 | Adds `bonus`, computed from the renamed column and rounded to two decimals. |
| 13 | Adds `total_pay` from `base_salary` and the `bonus` in the same call. |
| 14 | Closes the `withColumns` dict. |
| 15 | Closes the chain. |
| 16 | Displays the final DataFrame. |

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Sales       | 90000
```

## Expected output

```output
+---+----+-----------+-----------+-------+---------+
| id|name| department|base_salary|  bonus|total_pay|
+---+----+-----------+-----------+-------+---------+
|  1| Ada|Engineering|     120000|12000.0| 132000.0|
|  2|Bola|      Sales|      90000| 9000.0|  99000.0|
+---+----+-----------+-----------+-------+---------+
```

## Common mistakes

- **Referencing an old name after renaming.** `F.col("salary")` fails once it became `base_salary`.
- **Using a Python value instead of a Column.** `withColumn("x", 1)` does not work; use `F.lit(1)`.
- **Expecting an error on duplicate names.** `withColumn` silently replaces.
- **Renaming into an existing name.** You get two columns with the same name, and later references become ambiguous.
- **Chaining twenty `withColumn` calls.** Each call stacks a projection, so the Catalyst plan gets long and hard to read. Use one `withColumns({...})` (PySpark 4.3 recommended) or a single `select`.
- **Forgetting that these are lazy.** Nothing is computed until an action.

## Performance tips

- Use `withColumns({...})` / `withColumnsRenamed({...})` for several changes at once (PySpark 4.3 recommended): one projection instead of a stack of them, so Catalyst plans stay small.
- Modify a column in place by reusing its name in `withColumns`, e.g. `{"name": F.regexp_replace(F.col("name"), r"\s+", " ")}` to normalise text.
- Combine derivations in one `select` when there are many: fewer projections to optimize.
- Avoid Python UDFs inside `withColumn`; use built-in functions.
- `withColumnRenamed` is cheap: it changes metadata only.
- If an intermediate DataFrame is reused, `cache()` it (covered in the performance module).
- Drop unused columns early to reduce memory.

## Interview questions

1. What happens when `withColumn` is called with an existing column name?
2. How do you add several columns at once?
3. Is `withColumnRenamed` a wide transformation?
4. How would you rename every column of a DataFrame?
5. Why does `withColumn("x", 1)` fail?

## Practice exercises

```quiz
{
  "question": "df already has a column named \"amount\". What does df.withColumn(\"amount\", F.col(\"amount\") * 2) do?",
  "options": ["Raises a duplicate column error", "Keeps both columns", "Replaces the column with the doubled values", "Drops the column"],
  "answer": 2,
  "explanation": "withColumn replaces the column when the name already exists; it does not create a duplicate."
}
```

```exercise
{
  "title": "Rename and add tax",
  "prompt": "Rename orders.amount to net_amount, then add a tax column equal to 20% of net_amount.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders",
  "solution": "from pyspark.sql import functions as F\n\nresult = (\n    orders\n    .withColumnRenamed(\"amount\", \"net_amount\")\n    .withColumn(\"tax\", F.round(F.col(\"net_amount\") * 0.20, 2))\n)",
  "explanation": "Rename first, then reference the new name. withColumn adds the derived column in a second projection."
}
```

## Summary

`withColumn` adds or replaces a column; `withColumnRenamed` renames one. Both are lazy and return new DataFrames. For several columns, prefer the PySpark 4.3 dict forms — `withColumns({...})` and `withColumnsRenamed({...})` — over long chains, and reuse a column's own name in `withColumns` to modify it in place (for example with `F.regexp_replace`).

See also [Add columns with withColumn](../../cookbook.html#a-009) — to add derived columns to a DataFrame.
