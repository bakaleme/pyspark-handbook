---
title: String Functions
summary: Clean, split, join and search text with Spark's built-in functions.
minutes: 13
level: Beginner
tags: [pyspark, strings, cleaning]
---

## What is it?

Spark's `pyspark.sql.functions` module includes dozens of string functions that run natively on the JVM: `upper`, `lower`, `initcap`, `trim`, `concat`, `concat_ws`, `substring`, `split`, `element_at`, `regexp_replace`, `regexp_extract`, `length`, `lpad`, `rpad`, and — new in Spark 4.3 — `jaro_winkler_similarity` for fuzzy matching, and more.

```python
F.upper("name")
F.trim("email")
F.concat_ws("-", "first", "last")
```

## Why do we need it?

Text is everywhere: names, emails, JSON keys, codes, logs. It is also messy: extra spaces, mixed case, inconsistent separators. Cleaning strings with Spark functions is fast and parallel. Doing it with Python UDFs is slower and harder to optimize.

## A simple real-world example

An employee feed has names with stray spaces and departments in mixed case. You want a clean display name and a login handle such as `ada-engineering`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"  Ada "</span><span class="flow-arrow">→ trim →</span><span class="flow-box">"Ada"</span><span class="flow-arrow">→ lower →</span><span class="flow-box flow-box-accent">"ada"</span></div>
  <div class="flow-row"><span class="flow-box">"Engineering"</span><span class="flow-arrow">→ lower →</span><span class="flow-box flow-box-accent">"engineering"</span></div>
  <figcaption>Functions nest: the output of one becomes the input of the next.</figcaption>
</figure>

Each string function is a native expression. When you call it, it returns a `Column`. Spark evaluates it per row, in the JVM, as part of the projection.


Important behaviours:

- `substring(col, pos, len)` is 1-based.
- `concat` returns null if any input is null; `concat_ws` skips null inputs (except the separator).
- `split` returns an array, not a string.
- `initcap(col)` title-cases each word — like Excel's `PROPER`: `"ada lovelace"` becomes `"Ada Lovelace"`.
- Array indexing: `split(col, "@")[1]` is **0-based** (Python style, index 1 is the second element), while `element_at(split(col, "@"), 2)` is **1-based** (SQL style, position 2 is also the second element). Both give the same element; pick one style and stay consistent.
- Spark 4.3 `jaro_winkler_similarity(col1, col2)` scores how alike two strings are (higher means more similar), for fuzzy matching such as names that differ by a typo: `"jon smith"` vs `"john smith"` scores about 0.97.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.upper("name")                    # uppercase
F.lower("name")                    # lowercase
F.trim("name")                     # both ends
F.ltrim("name")                    # left only
F.rtrim("name")                    # right only
F.length("name")                   # character count
F.initcap("name")                  # title case each word (Excel PROPER): "ada lovelace" -> "Ada Lovelace"
F.concat("first", F.lit(" "), "last")
F.concat_ws("-", "first", "last")
F.substring("code", 1, 3)           # 1-based
F.split("email", "@")              # returns an array
F.split("email", "@")[1]           # 0-based index: 1 = second element (the domain)
F.element_at(F.split("email", "@"), 2)  # 1-based position: 2 = second element (same value)
F.jaro_winkler_similarity(F.col("name_a"), F.col("name_b"))  # Spark 4.3 fuzzy match score
F.regexp_replace("phone", "[^0-9]", "")
F.regexp_extract("email", "(.+)@(.+)", 2)
F.lpad("id", 5, "0")                # pad on the left
F.rpad("code", 4, "x")              # pad on the right
F.instr("email", "@")               # 1-based position, 0 if absent
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
name     | department
"  Ada " | Engineering
"Bola"   | Sales
"Chen"   | Engineering
```

## Expected output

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

- **Comparing before trimming**: `" paid" != "paid"`. Trim first.
- **Off-by-one with `substring`**: it is 1-based, not 0-based like Python slicing.
- **Expecting `concat` to skip nulls**: it returns null. Use `concat_ws` if you want nulls skipped.
- **Forgetting `split` returns an array**, not a string. Index it or use `element_at`.
- **Mixing up `[idx]` and `element_at` bases:** `split(...)[1]` (0-based, Python style) and `element_at(..., 2)` (1-based, SQL style) are the same second element — using `element_at(..., 1)` gives the first element instead.
- **Regex escaping**: in SQL strings, `\\d` is often needed where Python would use `\d`.
- **Case-sensitive matching**: `"Paid" != "paid"`. Normalize with `lower`.
- **Using Python methods on Columns**: `col.strip()` is not the Spark `trim`.

## Performance tips

- Prefer simple functions (`trim`, `lower`) over regex when possible.
- Regex functions are powerful but slower; keep patterns simple and anchored.
- Compute cleaned values once, alias them, then reuse.
- Avoid Python UDFs for string work: Spark's built-ins stay in the JVM.
- Push string filters early so fewer rows reach later stages.

## Interview questions

1. What is the difference between `concat` and `concat_ws`?
2. How do you extract the domain from an email column?
3. Why is `substring` 1-based in Spark but Python slicing is 0-based?
4. What happens when `concat` receives a null?
5. How do you remove all non-digit characters from a phone number?
6. What is the difference between `split(col, "@")[1]` and `element_at(split(col, "@"), 2)`?
7. How would you fuzzy-match names that may contain typos, using Spark 4.3?

## Practice exercises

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

Spark's string functions clean, combine, split and search text in parallel — including `initcap` title-casing and Spark 4.3 `jaro_winkler_similarity` for fuzzy matching. They are native expressions, so prefer them over Python UDFs. Watch out for nulls in `concat`, 1-based positions (and 0-based `[idx]` on split arrays), and case sensitivity.

See also [Join strings with concat](../../cookbook.html#b-009) — to join string columns into one value.
