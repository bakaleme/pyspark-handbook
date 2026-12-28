---
title: JSON Processing
summary: Parse JSON strings inside columns into typed fields.
minutes: 13
level: Beginner
tags: [pyspark, json, nested-data]
---

## What is it?

JSON reaches Spark as files (`spark.read.json(path)`) or as strings inside a column, such as a `payload` field. This lesson covers the second case.

## Example

A signup service writes rows like `{"name": "Ada", "age": 36}`. The analytics team needs `name` and `age` columns, plus the raw name as text for a check.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">'{"name":"Ada","age":36}'</span><span class="flow-arrow">→ from_json(schema) →</span><span class="flow-box flow-box-accent">struct(name: "Ada", age: 36)</span></div>
  <div class="flow-row"><span class="flow-box">struct(name: "Ada", age: 36)</span><span class="flow-arrow">→ to_json →</span><span class="flow-box flow-box-accent">'{"name":"Ada","age":36}'</span></div>
  <figcaption>from_json parses with types; to_json serializes back to text.</figcaption>
</figure>

- `from_json(col, schema)` parses each string into a typed struct, array or map; malformed strings and missing or mistyped fields become null.
- `get_json_object(col, "$.path")` reads one value as a **string**; `to_json(col)` serializes a struct or array back to JSON. Paths use `$` for the root: `$.name`, `$.items[0].price`.
- **VARIANT (Spark 4).** `F.parse_json("payload")` turns a JSON string into a VARIANT without a schema, and `F.variant_get("v", "$.user.name", "string")` reads a typed field. `parse_json` throws on invalid JSON; use `try_parse_json` and `try_variant_get` for dirty data. Spark 4.3 adds `variant_set` (upsert), `variant_insert` (error if present), `variant_delete`, `variant_array_append` and `variant_strip_nulls`.
- **JSON_TABLE (Spark 4.3).** SQL `LATERAL JSON_TABLE(payload, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty'))` shreds a JSON array into typed rows. `LATERAL` is needed when referencing an outer column; use `STRING`, because bare `VARCHAR` needs a length.

## Code

```python
from pyspark.sql import functions as F
from pyspark.sql.types import StructType, StructField, StringType, IntegerType

schema = StructType([
    StructField("name", StringType(), True),
    StructField("age", IntegerType(), True),
])
raw = spark.createDataFrame(
    [('{"name": "Ada", "age": 36, "items": [{"sku": "A1", "qty": 2}, {"sku": "B2", "qty": 1}]}',),
     ('{"name": "Bola", "age": 28, "items": [{"sku": "C3", "qty": 5}]}',)],
    ["payload"],
)
parsed = raw.select(
    F.from_json("payload", schema).alias("data"),
    F.get_json_object("payload", "$.name").alias("name_text"),
)
parsed.select("data.name", "data.age", "name_text").show()

renamed = raw.withColumn("v", F.parse_json("payload")).select(
    F.variant_get(F.variant_set("v", "$.name", F.lit("Grace")), "$.name", "string").alias("name2"),
)
renamed.show()

raw.createOrReplaceTempView("raw_json")
spark.sql("""
    SELECT jt.sku, jt.qty
    FROM raw_json d,
    LATERAL JSON_TABLE(d.payload, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty')) AS jt
""").show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 2 | Imports schema classes. |
| 4-7 | Defines a two-field schema: name and age. |
| 8-12 | Creates two rows, each holding a JSON string with an `items` array. |
| 13 | Starts the parse projection. |
| 14 | Parses the payload into a struct named `data`. |
| 15 | Extracts the name with a JSON path, as text. |
| 16 | Closes the projection. |
| 17 | Reads fields from the struct and shows them. |
| 19-21 | Parses each payload to VARIANT with `parse_json`, overwrites `$.name` with `variant_set`, and reads it back typed with `variant_get`. |
| 22 | Shows that every name became `"Grace"`. |
| 24 | Registers the raw payloads as a temp view for SQL. |
| 25-29 | Runs `JSON_TABLE`: one output row (and typed `sku`/`qty` columns) per element of `$.items[*]`. |

Expected output:

```output
+----+---+---------+
|name|age|name_text|
+----+---+---------+
| Ada| 36|      Ada|
|Bola| 28|     Bola|
+----+---+---------+

+-----+
|name2|
+-----+
|Grace|
|Grace|
+-----+

+---+---+
|sku|qty|
+---+---+
| A1|  2|
| B2|  1|
| C3|  5|
+---+---+
```

## Common mistakes

- **Single quotes in JSON.** `{'name': 'Ada'}` is invalid; JSON needs double quotes.
- **Schema mismatch.** A string `age` gives `"36"` and breaks math.
- **Expecting typed output from `get_json_object`.** It always returns a string.
- **Expecting `parse_json` to tolerate bad JSON.** It throws; use `try_parse_json` and `try_variant_get`.

## Practice

```quiz
{
  "question": "payload holds {\"items\": [{\"sku\": \"A1\", \"qty\": 2}, {\"sku\": \"B2\", \"qty\": 1}]}. What does LATERAL JSON_TABLE(payload, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty')) produce?",
  "options": ["One row with sku = \"A1,B2\"", "Two rows: (A1, 2) and (B2, 1)", "One VARIANT column, unparsed", "An error, because arrays cannot become rows"],
  "answer": 1,
  "explanation": "The [*] row path picks each array element as a row, and COLUMNS projects typed sku and qty values from each element, in one SQL statement."
}
```

```exercise
{
  "title": "Rename a field inside a VARIANT",
  "prompt": "Parse payload as VARIANT, set $.name to \"Grace\" with variant_set, then read the new name back as string with variant_get as new_name.",
  "starter": "from pyspark.sql import functions as F\n\nresult = raw.withColumn(\"v\", F.parse_json(\"payload\")).select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = raw.withColumn(\"v\", F.parse_json(\"payload\")).select(\n    F.variant_get(F.variant_set(\"v\", \"$.name\", F.lit(\"Grace\")), \"$.name\", \"string\").alias(\"new_name\"),\n)",
  "explanation": "parse_json needs no schema, variant_set overwrites $.name in place, and variant_get reads it back as a typed string."
}
```

## Summary

`from_json` parses a JSON string into typed data, `get_json_object` returns one string field, and `to_json` serializes back. Give `from_json` an explicit schema, use VARIANT when the shape changes, and shred JSON arrays into rows with `JSON_TABLE`.

See also [Parse JSON into VARIANT and read typed values](../../cookbook.html#n-001), [Transform VARIANT documents in place](../../cookbook.html#n-002) and [Flatten nested JSON into typed rows with JSON_TABLE](../../cookbook.html#n-003).
