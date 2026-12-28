---
title: String Functions
summary: Clean, split, join and search text with Spark's built-in functions.
minutes: 13
level: Beginner
tags: [pyspark, strings, cleaning]
---

## What is it?

Spark's `pyspark.sql.functions` module includes native string functions that run on the JVM: `upper`, `lower`, `initcap`, `trim`, `concat`, `concat_ws`, `substring`, `split`, `element_at`, `regexp_replace`, `regexp_extract`, `length`, `lpad`, `rpad`, and Spark 4.3's `jaro_winkler_similarity` for fuzzy matching.

## Example

An employee feed has names with stray spaces and departments in mixed case. You want a clean display name and a login handle such as `ada-engineering`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"  Ada "</span><span class="flow-arrow">→ trim →</span><span class="flow-box">"Ada"</span><span class="flow-arrow">→ lower →</span><span class="flow-box flow-box-accent">"ada"</span></div>
  <div class="flow-row"><span class="flow-box">"Engineering"</span><span class="flow-arrow">→ lower →</span><span class="flow-box flow-box-accent">"engineering"</span></div>
  <figcaption>Functions nest: the output of one becomes the input of the next.</figcaption>
</figure>

Each string function is a native expression that returns a `Column`; Spark evaluates it per row in the JVM, faster than a Python UDF and fully parallel.

Important behaviours:

- `substring(col, pos, len)` is 1-based.
- `concat` returns null if any input is null; `concat_ws` skips null inputs except the separator.
- `split` returns an array, not a string.
- `initcap(col)` title-cases each word like Excel's `PROPER`: `"ada lovelace"` becomes `"Ada Lovelace"`.
- Array indexing: `split(col, "@")[1]` is 0-based, while `element_at(split(col, "@"), 2)` is 1-based. Both give the same second element.
- Spark 4.3 `jaro_winkler_similarity(col1, col2)` scores how alike two strings are for fuzzy matching; `"jon smith"` and `"john smith"` score about 0.97.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [("  Ada ", "Engineering"), ("Bola", "Sales"), ("Chen", "Engineering")],
    ["name", "department"],
)
result = employees.select(
    F.trim(F.col("name")).alias("name"),
    F.upper(F.col("department")).alias("dept"),
    F.concat_ws("-", F.lower(F.trim(F.col("name"))), F.lower(F.col("department"))).alias("handle"),
    F.length(F.trim(F.col("name"))).alias("name_len"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three rows, two of them with padded names. |
| 7 | Starts the projection. |
| 8 | Removes leading and trailing spaces from `name`. |
| 9 | Makes the department uppercase. |
| 10 | Joins the trimmed, lowercased name and the lowercase department with a dash, giving `ada-engineering`. |
| 11 | Measures the trimmed name. |
| 12 | Closes the projection. |
| 13 | Shows the result. |

Expected output:

```output
+----+-----------+----------------+--------+
|name|       dept|          handle|name_len|
+----+-----------+----------------+--------+
| Ada|ENGINEERING| ada-engineering|       3|
|Bola|      SALES|      bola-sales|       4|
|Chen|ENGINEERING|chen-engineering|       4|
+----+-----------+----------------+--------+
```

## Common mistakes

- **Comparing before trimming.** `" paid" != "paid"`; trim first.
- **Off-by-one with `substring`.** It is 1-based, unlike Python slicing.
- **Expecting `concat` to skip nulls.** It returns null; use `concat_ws`.
- **Mixing `[idx]` and `element_at` bases.** `split(...)[1]` is 0-based; `element_at(..., 2)` is 1-based; both are the second element.

## Practice

```quiz
{
  "question": "F.concat(F.lit(\"a\"), F.lit(None)) returns:",
  "options": ["\"a\"", "\"anull\"", "null", "An error"],
  "answer": 2,
  "explanation": "concat returns null when any argument is null. concat_ws skips null arguments instead."
}
```

```exercise
{
  "title": "Normalize an email",
  "prompt": "Trim and lowercase the email column, then extract the domain part after @ as domain.",
  "starter": "from pyspark.sql import functions as F\n\nresult = emails.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = emails.select(\n    F.lower(F.trim(\"email\")).alias(\"email\"),\n    F.split(F.lower(F.trim(\"email\")), \"@\")[1].alias(\"domain\"),\n)",
  "explanation": "trim removes spaces, lower normalizes case, and split returns an array whose second element is the domain."
}
```

## Summary

Spark's string functions clean, combine, split and search text in parallel, including `initcap` and Spark 4.3 `jaro_winkler_similarity` for fuzzy matching. They are native expressions, so prefer them over Python UDFs, and watch out for nulls in `concat`, 1-based positions and case sensitivity.

See also [Join strings with concat](../../cookbook.html#b-009) — to join string columns into one value.
