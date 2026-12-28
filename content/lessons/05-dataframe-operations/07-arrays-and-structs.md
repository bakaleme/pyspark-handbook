---
title: Arrays and Structs
summary: Store lists and records inside a single column, and read them back.
minutes: 13
level: Beginner
tags: [pyspark, complex-types, arrays, structs]
---

## What is it?

Spark supports complex types inside one column: an **array** is an ordered list of values of the same type such as `["Python", "Spark"]`, and a **struct** is a record with named fields such as `{city: "Lagos", country: "NG"}`.

## Example

An HR feed has employee Ada with skills `["Python", "Spark"]` and office `{city: "Lagos", country: "NG"}`. You want her skill count, first skill, Spark membership and city.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">skills = ["Python", "Spark"]</span><span class="flow-arrow">→ size →</span><span class="flow-box flow-box-accent">2</span></div>
  <div class="flow-row"><span class="flow-box">office = {city: "Lagos"}</span><span class="flow-arrow">→ col("office.city") →</span><span class="flow-box flow-box-accent">"Lagos"</span></div>
  <figcaption>Arrays hold many values; structs hold named fields. Both stay in one column.</figcaption>
</figure>

- An array column holds one array per row; a struct column holds one record per row.
- Access struct fields with dots (`col("office.city")`). Access elements with `element_at` (1-based) or Column indexing (0-based).
- Higher-order functions such as `transform` apply a lambda to each element without exploding rows.
- `split` turns a delimited string into an array; then index it or use `array_contains`. Remember `[1]` is the second element, while `element_at(col, 1)` is the first.
- Per group, `collect_list` keeps duplicates, `collect_set` keeps distinct values, and Spark 4.3 `collect_union` merges arrays with no duplicates; on an array column, `collect_list` returns an array of arrays.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two employees, each with an array of skills. |
| 7-10 | Adds a nested struct column named `office` with city and country fields. |
| 11-17 | Selects the name, array size, membership check, first skill (1-based), and struct field. |
| 18 | Shows the result. |
| 20-23 | Creates two outlet types as plain strings. |
| 24 | Splits `outlet_type` on a space into the array column `parts`. |
| 25-29 | Reads the second element with 0-based `[1]` and tests membership with `array_contains`. |
| 31-34 | Creates two rows whose `tags` column holds one array each. |
| 35-39 | Groups by `id`: `collect_list` keeps both arrays, `collect_set` keeps distinct arrays, and Spark 4.3 `collect_union` merges elements with no duplicates; sorting keeps display order stable. |

Expected output:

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

- **Using `element_at(..., 0)`.** It is 1-based, so index 0 is invalid; Python-style `col("skills")[0]` is 0-based instead.
- **Forgetting that `array_contains` returns null for a null array**, not false.
- **Trying to access a struct field on an array.** Explode or `transform` first.
- **Expecting `collect_list` to flatten an array column.** It gathers whole arrays; use Spark 4.3 `collect_union` to merge elements across rows.

## Practice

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

Arrays hold lists, structs hold records, and both live inside ordinary columns. Use `size`, `array_contains`, `element_at` and dotted access without changing row counts, and `collect_list`, `collect_set` or Spark 4.3 `collect_union` to gather arrays per group.

See also [struct: group columns into a record](../../cookbook.html#h-006) — to group columns into a single struct value.
