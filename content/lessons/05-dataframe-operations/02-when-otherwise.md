---
title: when and otherwise
summary: Write if/else logic as native Spark conditional expressions.
minutes: 11
level: Beginner
tags: [pyspark, conditional, cleaning]
---

## What is it?

`F.when(condition, value)` is Spark's `CASE WHEN`. Chain `.when(...)` for more branches and `.otherwise(value)` for the default. It mirrors SQL `CASE WHEN ... THEN ... ELSE ... END` and keeps the logic native, so Spark can optimize it instead of running a slow Python UDF.

## Example

An HR dashboard labels each employee: salary of 110,000 or more is `senior`, salary of 95,000 or more is `mid`, and anything else is `junior`.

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

Spark 4 runs with ANSI mode on by default (`spark.sql.ansi.enabled=true`), so every `when`/`otherwise` branch must return a compatible type. Mixing a number branch with a text branch, such as `F.when(cond, 1).otherwise("small")`, raises a cast error instead of silently coercing. Keep all branches the same type or cast them deliberately.

## Code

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

Expected output:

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

- **Forgetting `otherwise`.** Unmatched rows become `null`.
- **Putting a broad condition first.** `salary >= 0 -> "normal"` before the senior branch makes every row normal.
- **Using Python `and`/`or`.** Columns need `&`, `|` and parentheses around each condition.
- **Mixing branch types.** A number in one branch and text in another fails under Spark 4 ANSI mode.

## Practice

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

`when`/`otherwise` is Spark's `CASE WHEN`: branches are checked in order, the first match wins, and a missing `otherwise` produces null. It is native and fast, and the right tool for categorizing rows.

See also [Conditional logic with when and otherwise](../../cookbook.html#b-006) — to encode conditional logic inside a column.
