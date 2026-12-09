---
title: Arrays and Structs
summary: Store lists and records inside a single column, and read them back.
minutes: 13
level: Beginner
tags: [pyspark, complex-types, arrays, structs]
---

## What is it?

Spark supports complex types inside one column:

- **Array**: an ordered list of values of the same type, such as `["Python", "Spark"]`.
- **Struct**: a record with named fields, such as `{city: "Lagos", country: "NG"}`.
- **Map**: key → value pairs (covered with nested data).

```python
F.size("skills")
F.array_contains("skills", "Spark")
F.col("office.city")
```

## Why do we need it?

JSON files, Parquet exports and APIs often return nested shapes. An employee record may include a list of skills and an office address. Flattening everything immediately loses meaning and costs shuffles. Complex types let you keep the shape and work with it directly.

## A simple real-world example

An HR feed has:

```text
employee: Ada
skills:   ["Python", "Spark"]
office:   {city: "Lagos", country: "NG"}
```

Questions: how many skills? Does Ada know Spark? What is her first skill? Which city?

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">skills = ["Python", "Spark"]</span><span class="flow-arrow">→ size →</span><span class="flow-box flow-box-accent">2</span></div>
  <div class="flow-row"><span class="flow-box">office = {city: "Lagos"}</span><span class="flow-arrow">→ col("office.city") →</span><span class="flow-box flow-box-accent">"Lagos"</span></div>
  <figcaption>Arrays hold many values; structs hold named fields. Both stay in one column.</figcaption>
</figure>

- An array column holds one array per row.
- A struct column holds one record per row, with a schema inside the schema.
- Access fields with dots: `col("office.city")`.
- Access elements with `element_at` (1-based) or Column indexing (0-based).
- Higher-order functions such as `transform` apply a lambda to each element without exploding rows.

### Turning a delimited string into an array

CSV-like text often packs a list into one string. The everyday workflow is `split`, index, then test:

```python
F.split("outlet_type", " ")                       # "Supermarket Type1" -> ["Supermarket", "Type1"]
F.split("outlet_type", " ")[1]                    # 0-based: "Type1"
F.array_contains(F.split("outlet_type", " "), "Type1")  # true / false
```

It is usually cleaner to split once into a named column, then read `[1]` and `array_contains("parts", "Type1")` from that column. Remember the two indexing styles differ: `[1]` is the second element, while `element_at(col, 1)` is the first.

### Collecting arrays per group

Three aggregators build one array per group, and they treat duplicates differently:

- `F.collect_list(col)` gathers every value, duplicates included. On an array column such as `tags`, it returns an array of arrays.
- `F.collect_set(col)` gathers distinct values. On an array column it keeps distinct whole arrays.
- **`F.collect_union(tags)` (Spark 4.3)** merges the array columns of every row in the group into one array with no duplicate elements. Rows `["Python", "Spark"]` and `["Spark", "SQL"]` merge to `["Python", "Spark", "SQL"]` — no explode, no `array_distinct` by hand.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.array(F.lit(1), F.lit(2))              # array literal
F.array_contains("skills", "Spark")
F.size("skills")
F.element_at("skills", 1)                # 1-based, negative counts from the end
F.sort_array("skills")
F.array_sort("skills")
F.slice("skills", 1, 2)
F.array_distinct("skills")

F.struct("name", "salary")               # build a struct
F.col("office.city")                    # read a field
F.col("office").getField("city")         # same thing

# Collecting values per group (aggregation, covered with groupBy later)
df.groupBy("customer_id").agg(F.collect_list("order_id").alias("orders"))
df.groupBy("department").agg(F.collect_set("city").alias("cities"))
df.groupBy("g").agg(F.collect_union("tags").alias("all_tags"))  # Spark 4.3: merge arrays, no duplicates
```

## Commonly used code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", ["Python", "Spark"]), (2, "Bola", ["SQL"])],
    ["id", "name", "skills"],
)
enriched = employees.withColumn(
    "office",
    F.struct(F.lit("Lagos").alias("city"), F.lit("NG").alias("country")),
)
result = enriched.select(
    "name",
    F.size("skills").alias("skill_count"),
    F.array_contains("skills", "Spark").alias("knows_spark"),
    F.element_at("skills", 1).alias("first_skill"),
    F.col("office.city").alias("city"),
)
result.show()

outlets = spark.createDataFrame(
    [(1, "Supermarket Type1"), (2, "Grocery Store")],
    ["id", "outlet_type"],
)
with_parts = outlets.withColumn("parts", F.split("outlet_type", " "))
with_parts.select(
    "outlet_type",
    F.col("parts")[1].alias("second_part"),
    F.array_contains("parts", "Type1").alias("is_type1"),
).show()

tag_rows = spark.createDataFrame(
    [(1, ["Python", "Spark"]), (1, ["Spark", "SQL"])],
    ["id", "tags"],
)
tag_rows.groupBy("id").agg(
    F.collect_list("tags").alias("as_list"),
    F.sort_array(F.collect_set("tags")).alias("as_set"),
    F.sort_array(F.collect_union("tags")).alias("unioned"),
).show(truncate=False)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two employees, each with an array of skills. |
| 7 | Adds a nested struct column named `office`. |
| 8 | Names the new column. |
| 9 | Builds the struct with two named fields. |
| 10 | Closes the call. |
| 11 | Starts the final projection. |
| 12 | Keeps the name. |
| 13 | Counts array elements. |
| 14 | Checks whether the array contains `"Spark"`. |
| 15 | Reads the first element (1-based). |
| 16 | Reads a field from the struct. |
| 17 | Closes the projection. |
| 18 | Shows the result. |
| 19-22 | Creates two outlet types as plain strings. |
| 23 | Splits `outlet_type` on a space into the array column `parts`. |
| 24-28 | Reads the second element with 0-based `[1]` and tests membership with `array_contains`. |
| 29-32 | Creates two rows whose `tags` column holds one array each. |
| 33-37 | Groups by `id`: `collect_list` keeps both arrays, `collect_set` keeps distinct arrays, and Spark 4.3 `collect_union` merges elements with no duplicates (the two sets are sorted only so the display order is stable). |

## Sample input

```text
id | name | skills
1  | Ada  | ["Python", "Spark"]
2  | Bola | ["SQL"]

outlets: (1, "Supermarket Type1"), (2, "Grocery Store")
tag_rows: (1, ["Python", "Spark"]), (1, ["Spark", "SQL"])
```

## Expected output

```output
+----+-----------+-----------+-----------+-----+
|name|skill_count|knows_spark|first_skill| city|
+----+-----------+-----------+-----------+-----+
| Ada|          2|       true|     Python|Lagos|
|Bola|          1|      false|        SQL|Lagos|
+----+-----------+-----------+-----------+-----+
+-----------------+-----------+--------+
|      outlet_type|second_part|is_type1|
+-----------------+-----------+--------+
|Supermarket Type1|      Type1|    true|
|    Grocery Store|      Store|   false|
+-----------------+-----------+--------+

+---+-------------------------------+-------------------------------+--------------------+
|id |as_list                        |as_set                         |unioned             |
+---+-------------------------------+-------------------------------+--------------------+
|1  |[[Python, Spark], [Spark, SQL]]|[[Python, Spark], [Spark, SQL]]|[Python, SQL, Spark]|
+---+-------------------------------+-------------------------------+--------------------+
```

## Common mistakes

- **Using `element_at(..., 0)`**: it is 1-based, so index 0 is invalid. Python-style `col("skills")[0]` is 0-based instead.
- **Forgetting that `array_contains` returns null for a null array**, not false.
- **Trying to access a struct field on an array**: explode or `transform` first.
- **Building a struct from tuples**: unnamed fields become `_1`, `_2`. Use named fields.
- **Passing a Python list where a Column is expected**: wrap it with `F.array(...)` or `F.lit([...])`.
- **Reading CSV as arrays**: CSV has no array type. Split a delimited string or read JSON/Parquet.
- **Mixing up `[1]` and `element_at(col, 1)`**: `[1]` is the second element (0-based); `element_at(..., 1)` is the first (1-based).
- **Expecting `collect_list` on an array column to flatten it**: it gathers whole arrays. Use Spark 4.3 `collect_union` to merge and deduplicate the elements across rows in a group.

## Performance tips

- Spark prunes unused struct fields when reading columnar formats, so selecting `customer.city` can avoid loading the rest.
- Avoid `explode` when `size`, `array_contains` or a higher-order function answers the question.
- Higher-order functions stay in the JVM; a Python UDF over array elements does not.
- Keep arrays reasonably small; huge arrays per row hurt memory and shuffle size.

## Interview questions

1. What is the difference between an array, a struct and a map?
2. How do you access a struct field?
3. Why is `element_at` 1-based while `col(...)[i]` is 0-based?
4. How do you count elements without exploding?
5. How would you build a struct column?
6. How do you turn `"Supermarket Type1"` into a flag for `Type1` without a UDF?
7. What is the difference between `collect_list`, `collect_set` and `collect_union` on an array column?

## Practice exercises

```quiz
{
  "question": "skills = [\"Python\", \"Spark\", \"SQL\"]. What does F.element_at(\"skills\", 2) return?",
  "options": ["\"Python\"", "\"Spark\"", "\"SQL\"", "null"],
  "answer": 1,
  "explanation": "element_at is 1-based, so 2 returns the second element, Spark. The 0-based equivalent is col(\"skills\")[1]."
}
```

```exercise
{
  "title": "Summarize an items array",
  "prompt": "Given an items array column, add item_count with its size and first_sku with the first element's sku field.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = orders.select(\n    \"order_id\",\n    F.size(\"items\").alias(\"item_count\"),\n    F.element_at(\"items\", 1).getField(\"sku\").alias(\"first_sku\"),\n)",
  "explanation": "size counts the array; element_at returns the first struct and getField reads its sku."
}
```

## Summary

Arrays hold lists, structs hold records, and both live inside ordinary columns. Use `size`, `array_contains`, `element_at` and dotted field access to work with them without changing the row count. Split delimited text into an array when you need `[idx]` indexing, and use `collect_list` / `collect_set` / Spark 4.3 `collect_union` to gather arrays per group.

See also [struct: group columns into a record](../../cookbook.html#h-006) — to group columns into a single struct value.
