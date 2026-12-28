---
title: Schema Evolution
summary: Handle new columns, renamed fields and type changes without silently breaking the pipeline.
minutes: 15
level: Advanced
tags: [spark, production, schema, evolution, parquet, compatibility]
---

## What is it?

**Schema evolution** is how a pipeline reacts when a source schema changes: a new column appears, a column disappears, a type changes, or a column is renamed.

## Example

An orders export adds a `discount` column that older Parquet files do not have. Reading without `mergeSchema` may miss it or show nulls; reading with `mergeSchema` returns `discount` for all rows, null where absent. Later, `unionByName` with `allowMissingColumns=True` keeps the pipeline running while a renamed column is migrated.

## How it works

- Parquet stores one schema per file. `mergeSchema` reads every footer and unions the fields; `spark.sql.parquet.mergeSchema` can enable it globally (default false).
- `unionByName(..., allowMissingColumns=True)` aligns by name and fills missing columns with null.
- A **schema contract** declares the canonical schema; incoming data is cast to it.
- Incompatible changes such as type narrowing or renames need a migration, not a merge.
- `mergeSchema` reads every file footer, so on huge tables prefer a canonical schema and cast on read.

## Code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "orders")

v1 = spark.createDataFrame([(1, "Ada")], ["id", "name"])
v2 = spark.createDataFrame([(2, "Grace", "NYC")], ["id", "name", "city"])

v1.write.mode("overwrite").parquet(path)
v2.write.mode("append").parquet(path)

# without mergeSchema, Spark uses one file's schema and may drop the new column
merged = spark.read.option("mergeSchema", "true").parquet(path)
print("with merge:", merged.columns)
merged.orderBy("id").show()

aligned = v1.unionByName(v2, allowMissingColumns=True)
aligned.show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports path helpers. |
| 4-5 | Creates a temporary directory and an output path. |
| 7-8 | Creates two DataFrames with different schemas. |
| 10-11 | Writes files with the first schema, then appends files with an extra column. |
| 14-16 | Reads all file footers with `mergeSchema`, prints the merged columns and shows the rows. |
| 18-19 | Aligns the two in-memory DataFrames by name, filling missing columns with null. |

Expected output:

```output
with merge: ['id', 'name', 'city']

+---+-----+----+
| id| name|city|
+---+-----+----+
|  1|  Ada|null|
|  2|Grace| NYC|
+---+-----+----+

+---+-----+----+
| id| name|city|
+---+-----+----+
|  1|  Ada|null|
+---+-----+----+
```

## Common mistakes

- Assuming `mergeSchema` is on by default; it is false.
- Relying on column order: `union` matches by position. Use `unionByName`.
- Silently narrowing types, for example decimal to double, which loses precision.
- Dropping unknown columns without logging, so data disappears quietly.

## Practice

```quiz
{
  "question": "Which read option merges different Parquet schemas?",
  "options": ["inferSchema", "mergeSchema", "header", "multiLine"],
  "answer": 1,
  "explanation": "mergeSchema reads all file footers and unions their fields into one schema."
}
```

```exercise
{
  "title": "Align two versions",
  "prompt": "Union v1 and v2 by name, filling missing columns with null.",
  "starter": "combined = v1.unionByName(...)",
  "solution": "combined = v1.unionByName(v2, allowMissingColumns=True)\ncombined.show()",
  "explanation": "unionByName matches columns by name and allowMissingColumns fills absent ones with null."
}
```

## Summary

Schema evolution handles new, missing, renamed and retyped columns. Use `mergeSchema` for file unions, `unionByName` for DataFrames, and an explicit canonical schema for contracts. Treat incompatible changes as migrations.

See also [Validate the incoming schema](../../cookbook.html#k-008) — to validate an incoming schema before trusting it.
