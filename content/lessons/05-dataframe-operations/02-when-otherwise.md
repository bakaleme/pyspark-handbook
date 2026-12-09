---
title: when and otherwise
summary: Write if/else logic as native Spark conditional expressions.
minutes: 11
level: Beginner
tags: [pyspark, conditional, cleaning]
---

## What is it?

`F.when(condition, value)` is Spark's `CASE WHEN`. Chain `.when(...)` for more branches and `.otherwise(value)` for the default.

```python
F.when(F.col("salary") >= 100000, "high").otherwise("standard")
```

It mirrors SQL:

```sql
CASE WHEN salary >= 100000 THEN 'high' ELSE 'standard' END
```

## Why do we need it?

Categorizing and flagging rows is everyday work: salary bands, order priority, status labels, cleaning bad values. `when` does it with a native expression, so Spark can optimize it. A Python UDF would be much slower.

## A simple real-world example

An HR dashboard labels each employee:

- salary ≥ 110,000 → `senior`
- salary ≥ 95,000 → `mid`
- anything else → `junior`

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">salary ≥ 110000 ?</span><span class="flow-arrow">yes →</span><span class="flow-box flow-box-accent">senior</span></div>
  <div class="flow-row"><span class="flow-box">salary ≥ 95000 ?</span><span class="flow-arrow">yes →</span><span class="flow-box flow-box-accent">mid</span></div>
  <div class="flow-row"><span class="flow-box">no match</span><span class="flow-arrow">→ otherwise →</span><span class="flow-box flow-box-accent">junior</span></div>
  <figcaption>Order matters: a broad first condition hides every later branch.</figcaption>
</figure>

1. Each `when` adds a branch with a condition and a result.
2. Branches are evaluated in order, and the first true condition wins.
3. If no branch matches, `otherwise` supplies the value.
4. Without `otherwise`, the result is `null`.

This is exactly SQL `CASE WHEN ... THEN ... ELSE ... END`: `F.when(cond, value)` is a
`WHEN cond THEN value` branch and `.otherwise(value)` is the `ELSE`.

**Spark 4 ANSI type safety:** Spark 4 runs with ANSI mode on by default
(`spark.sql.ansi.enabled=true`), so every `when`/`otherwise` branch must return a compatible
type. Mixing a number branch with a text branch — `F.when(cond, 1).otherwise("small")` —
now raises a cast error instead of silently coercing. Keep all branches the same type
(or cast them deliberately with `.cast(...)`).

## PySpark syntax

```python
from pyspark.sql import functions as F

F.when(F.col("amount") > 100, "large").otherwise("small")

# Several branches
F.when(F.col("score") >= 90, "A") \
 .when(F.col("score") >= 80, "B") \
 .otherwise("C")

# Condition on null
F.when(F.col("city").isNull(), "unknown").otherwise(F.col("city"))

# Combine conditions with & and | — parentheses around each condition.
# Chain several branches; the first true condition wins.
F.when((F.col("status") == "paid") & (F.col("amount") > 0), "valid") \
 .when((F.col("status") == "paid") | (F.col("amount") > 1000), "review") \
 .otherwise("check")
```

Every branch value must have a compatible type under Spark 4 ANSI mode (on by default):
`F.when(cond, 1).otherwise("small")` fails. Use `"1"`/`"2"`, or cast branches to one type.

## Commonly used code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", 120000), (2, "Bola", 90000), (3, "Chen", 105000)],
    ["id", "name", "salary"],
)
result = employees.withColumn(
    "band",
    F.when(F.col("salary") >= 110000, "senior")
    .when(F.col("salary") >= 95000, "mid")
    .otherwise("junior"),
)
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three employees with salaries. |
| 7 | Starts `withColumn`. |
| 8 | Names the new column `band`. |
| 9 | First branch: 110,000 or more is senior. |
| 10 | Second branch: 95,000 or more is mid. |
| 11 | Everyone else is junior. |
| 12 | Closes the `withColumn` call. |
| 13 | Shows the result. |

## Sample input

```text
employees
id | name | salary
1  | Ada  | 120000
2  | Bola | 90000
3  | Chen | 105000
```

## Expected output

```output
+---+----+------+------+
| id|name|salary|  band|
+---+----+------+------+
|  1| Ada|120000|senior|
|  2|Bola| 90000|junior|
|  3|Chen|105000|   mid|
+---+----+------+------+
```

## Common mistakes

- **Forgetting `otherwise`**: unmatched rows become `null`.
- **Putting a broad condition first**: `salary >= 0 -> "normal"` before the senior branch makes every row normal.
- **Using Python `and`/`or`**: Columns need `&`, `|` and parentheses.
- **Confusing `when` with an action**: it returns a Column and does nothing until used in `select` or `withColumn`.
- **Comparing to a string number**: `F.col("amount") > "100"` is a type mismatch.
- **Forgetting that null conditions are false**: a null salary never matches; handle it with `isNull`.
- **Mixing branch types** (`1` in one branch, `"small"` in another): Spark 4 ANSI mode raises a cast error. Keep branch types compatible or cast them to one type.

## Performance tips

- `when` compiles to a native `CASE WHEN`: no Python serialization.
- Order branches from most specific to most general to avoid useless checks.
- Keep the number of branches reasonable; a lookup via a small join can be clearer for dozens of categories.
- Use `when(...).otherwise(...)` instead of a UDF for simple if/else logic.

## Interview questions

1. What does `when` return if no branch matches and there is no `otherwise`?
2. How does Spark decide which branch wins when several conditions are true?
3. What is the SQL equivalent of `when`/`otherwise`?
4. How do you handle nulls inside a `when` condition?
5. Why is a UDF usually a worse choice than `when`?

## Practice exercises

```quiz
{
  "question": "What is the result of F.when(F.col(\"x\") > 10, \"big\") with no otherwise, when x = 3?",
  "options": ["\"small\"", "null", "An error", "3"],
  "answer": 1,
  "explanation": "No branch matches and no default is given, so the expression evaluates to null."
}
```

```exercise
{
  "title": "Classify order size",
  "prompt": "Add a size column: small when amount < 50, medium when amount is between 50 and 200, large when it is above 200.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders.withColumn(\"size\", ",
  "solution": "from pyspark.sql import functions as F\n\nresult = orders.withColumn(\n    \"size\",\n    F.when(F.col(\"amount\") < 50, \"small\")\n    .when(F.col(\"amount\") <= 200, \"medium\")\n    .otherwise(\"large\"),\n)",
  "explanation": "After the first branch, the second condition only sees amounts of 50 or more. The final otherwise catches everything above 200."
}
```

## Summary

`when`/`otherwise` is Spark's `CASE WHEN`. Branches are checked in order, the first match wins, and a missing `otherwise` produces null. It is native, fast and the right tool for categorizing rows.

See also [Conditional logic with when and otherwise](../../cookbook.html#b-006) — to encode conditional logic inside a column.
