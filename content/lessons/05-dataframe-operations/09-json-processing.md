---
title: JSON Processing
summary: Parse JSON strings inside columns into typed fields.
minutes: 13
level: Beginner
tags: [pyspark, json, nested-data]
---

## What is it?

JSON can reach Spark in two ways:

1. As **files**: `spark.read.json(path)` (covered in the Reading Data lesson).
2. As **strings inside a column**: an API response, a log line, a `payload` field.

This lesson is about the second case, using `from_json`, `to_json` and `get_json_object`.

```python
F.from_json("payload", schema)
F.get_json_object("payload", "$.name")
F.to_json(F.struct("name", "age"))
F.variant_get(F.parse_json("payload"), "$.user.name", "string")  # Spark 4 VARIANT
```

Spark 4 also adds the **VARIANT** type for flexible semi-structured JSON, and Spark 4.3 adds SQL `JSON_TABLE` to shred nested JSON straight into typed rows.

## Why do we need it?

APIs and event pipelines commonly store a JSON document in one string column. You cannot filter or aggregate its fields until you parse it. Parsing with a schema turns it into a struct with real types: integers stay integers, arrays stay arrays. `get_json_object` is a lighter option when you need one field.

But schemas are rigid. When producers add fields, rename keys or nest new objects, a fixed `from_json` schema breaks or silently nulls the new data. VARIANT stores the whole document without a schema, so you can extract fields as you discover them and promote the stable ones later.

## A simple real-world example

A signup service writes rows like:

```text
{"name": "Ada", "age": 36}
```

The analytics team needs a table with `name` and `age` columns, plus the raw name as text for a quick check.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">'{"name":"Ada","age":36}'</span><span class="flow-arrow">→ from_json(schema) →</span><span class="flow-box flow-box-accent">struct(name: "Ada", age: 36)</span></div>
  <div class="flow-row"><span class="flow-box">struct(name: "Ada", age: 36)</span><span class="flow-arrow">→ to_json →</span><span class="flow-box flow-box-accent">'{"name":"Ada","age":36}'</span></div>
  <figcaption>from_json parses with types; to_json serializes back to text.</figcaption>
</figure>

- `from_json(col, schema)` parses each string. The schema decides the output type (struct, array, map).
- If a string is malformed, the result is null (by default).
- If a field is missing or has the wrong type, that field is null.
- `get_json_object(col, "$.path")` reads one value and returns it as a **string**.
- `to_json(col)` goes the other way: a struct or array becomes a JSON string.

JSON paths use `$` for the root: `$.name`, `$.items[0].price`.

### VARIANT: semi-structured JSON without a rigid schema (Spark 4)

`F.parse_json("payload")` turns a JSON string into a **VARIANT** value: the whole document, with no schema to declare or keep in sync. Read a field out with a typed cast:

```python
F.variant_get("v", "$.user.name", "string")   # typed extraction; null if the path is missing
F.variant_get("v", "$.user.age", "int")
```

`parse_json` throws on invalid JSON. For dirty data use `F.try_parse_json(...)`, which returns null instead, and `F.try_variant_get(...)` in place of `variant_get` when a bad cast should become null rather than an error.

Spark 4.3 adds in-place VARIANT transformation functions. Each takes a VARIANT, a JSONPath and a value, and returns a new VARIANT:

| Function | What it does |
| --- | --- |
| `F.variant_set(v, "$.user.name", F.lit("Grace"))` | Set a field, creating it if missing (upsert) |
| `F.variant_insert(v, "$.city", F.lit("Lagos"))` | Insert a new field (error if it already exists) |
| `F.variant_delete(v, "$.extra")` | Remove field(s) at the given path(s) |
| `F.variant_array_append(v, "$.tags", F.lit("b"))` | Append a value to the array at the path |
| `F.variant_strip_nulls(v)` | Recursively remove null fields and array elements |

`try_variant_set`, `try_variant_insert`, `try_variant_array_append` and `try_variant_get` return null on failure instead of throwing. There are no `try_` versions of `variant_delete` or `variant_strip_nulls` in Spark 4.3.

### JSON_TABLE: JSON arrays become rows in one SQL statement (Spark 4.3)

When a JSON document holds an array you need as rows, SQL `JSON_TABLE` shreds it in a single statement. The row path `$.items[*]` picks each array element as a row, and `COLUMNS` declares typed output columns:

```sql
SELECT jt.sku, jt.qty
FROM raw_json d,
LATERAL JSON_TABLE(d.payload, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty')) AS jt
```

Use `LATERAL` when the JSON expression references a column of the outer table, and write `STRING` (bare `VARCHAR` needs a length in Spark). Without `LATERAL` Spark cannot resolve the outer column. `NULL ON ERROR` (the default) yields no rows for null or malformed JSON; `ERROR ON ERROR` raises instead.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.from_json("payload", schema)
F.from_json("payload", "name string, age int")     # DDL schema string
F.get_json_object("payload", "$.name")
F.to_json(F.struct("name", "age"))
F.to_json("items")

# VARIANT (Spark 4): parse without a schema, extract with a cast
F.parse_json("payload")                                    # JSON string -> VARIANT
F.variant_get("v", "$.user.name", "string")                # typed value, null if missing
F.try_variant_get("v", "$.user.age", "int")                # null on a bad cast, no error

# VARIANT transforms (Spark 4.3): each returns a new VARIANT
F.variant_set("v", "$.user.name", F.lit("Grace"))          # upsert a field
F.variant_insert("v", "$.city", F.lit("Lagos"))            # insert a new field
F.variant_delete("v", "$.extra")                           # remove a field
F.variant_array_append("v", "$.tags", F.lit("b"))          # append to an array
F.variant_strip_nulls("v")                                 # drop null fields/elements
F.try_variant_set("v", "$.user.name", F.lit("Grace"))      # null instead of throwing
```

A DDL string is a compact schema alternative:

```python
schema = "name string, age int, tags array<string>"
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
payload
{"name": "Ada", "age": 36, "items": [{"sku": "A1", "qty": 2}, {"sku": "B2", "qty": 1}]}
{"name": "Bola", "age": 28, "items": [{"sku": "C3", "qty": 5}]}
```

## Expected output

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

- **Single quotes**: `{'name': 'Ada'}` is not valid JSON. Use double quotes.
- **Schema mismatch**: if `age` is declared as string, you get `"36"`, and math may fail.
- **Assuming malformed JSON fails**: by default it becomes null. Use `options={"mode": "FAILFAST"}` when validating.
- **Expecting typed output from `get_json_object`**: it always returns a string.
- **Forgetting to escape quotes** in Python. Use single-quoted Python strings around double-quoted JSON.
- **Confusing `spark.read.json` (files) with `from_json` (column)**.
- **Case-sensitive paths**: `$.Name` is not `$.name`.
- **Expecting `parse_json` to tolerate bad JSON**: it throws. Use `try_parse_json` for dirty payloads, and `try_variant_get` when a cast may fail.
- **Confusing `variant_set` with `variant_insert`**: `set` upserts (creates if missing); `insert` errors if the field already exists.
- **Forgetting `LATERAL` in `JSON_TABLE`**: when the JSON expression is a column of another table, Spark needs `LATERAL JSON_TABLE(d.payload, ...)` to see it.
- **Writing bare `VARCHAR` in `JSON_TABLE`**: Spark requires a length for `VARCHAR`; use `STRING`.

## Performance tips

- Parse once with `from_json`, then reuse the struct fields. Repeated `get_json_object` calls re-parse the string.
- Prefer `from_json` with an explicit schema over `inferSchema` on files.
- Avoid a Python UDF with `json.loads`: it breaks the JVM pipeline and is much slower.
- If you read JSON files, let Spark handle them directly.
- Select only the parsed fields you need.
- Use `JSON_TABLE` instead of `from_json` + `explode` + field reads when an array must become rows: one statement, typed columns, one traversal per document.
- Keep VARIANT at the edges: parse flexibly there, then promote stable fields to a typed struct with `variant_get` casts for the rest of the pipeline.

## Interview questions

1. What is the difference between `spark.read.json` and `from_json`?
2. What does `from_json` return when the string is invalid?
3. Why does `get_json_object` return strings only?
4. How do you parse a JSON array into rows?
5. How do you go from a struct back to a JSON string?
6. When would you choose VARIANT over a fixed `from_json` schema?
7. What does SQL `JSON_TABLE` do with `'$.items[*]'`, and why does it need `LATERAL` for a column?
8. What is the difference between `variant_set` and `variant_insert`?

## Practice exercises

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

`from_json` parses a JSON string into typed nested data, `get_json_object` pulls out one string field, and `to_json` serializes back. Always give `from_json` an explicit schema, and validate the input if silent nulls would hide bad data. When the shape keeps changing, store Spark 4 VARIANT instead (`parse_json` + `variant_get`), edit it in place with Spark 4.3 `variant_set` / `variant_insert` / `variant_delete` / `variant_array_append` / `variant_strip_nulls`, and shred JSON arrays into typed rows with SQL `JSON_TABLE`. Runnable versions: [Parse JSON into VARIANT and read typed values](../../cookbook.html#n-001), [Transform VARIANT documents in place](../../cookbook.html#n-002), and [Flatten nested JSON into typed rows with JSON_TABLE](../../cookbook.html#n-003) in the PySpark Cookbook.
