---
title: Schema Evolution
summary: Handle new columns, renamed fields and type changes without silently breaking the pipeline.
minutes: 15
level: Advanced
tags: [spark, production, schema, evolution, parquet, compatibility]
---

## What is it?

**Schema evolution** is how a pipeline reacts when a source schema changes:

- A new column appears.
- A column disappears.
- A type changes (`int` to `long`, `string` to `decimal`).
- A column is renamed.

```python
spark.read.option("mergeSchema", "true").parquet(path)
v1.unionByName(v2, allowMissingColumns=True)
```

## Why do we need it?

Sources change without warning. A new field is added to an API. A numeric id grows past
the integer limit. A partner renames `customer` to `customer_id`.

Without a plan, a pipeline either fails at 2 a.m. or, worse, keeps running with nulls in
a renamed column.

## A simple real-world example

An orders export adds a `discount` column. The old Parquet files do not have it. A read
without `mergeSchema` uses one file's schema, so `discount` may be missing or null for
old data. A read with `mergeSchema` returns `discount` for all rows, null where absent.

Later, a column is renamed. `unionByName` with `allowMissingColumns=True` keeps the
pipeline running while the team migrates.

## How it works

```text
v1 schema: id, name          v2 schema: id, name, city
        │                            │
        └──────── mergeSchema ───────┘
                     │
                     ▼
          id, name, city  (city null for v1 rows)

rename:  old_name ──▶ canonical_name
type:    int ──▶ bigint ──▶ decimal (widen, never silently narrow)
```

- Parquet stores one schema per file. `mergeSchema` reads every footer and unions the
  fields.
- `spark.sql.parquet.mergeSchema` can enable it globally (default false).
- `unionByName(..., allowMissingColumns=True)` aligns by name and fills missing columns
  with null.
- A **schema contract** declares the canonical schema; incoming data is cast to it.
- Incompatible changes (type narrowing, rename) need a migration, not a merge.

## PySpark syntax

```python
spark.read.option("mergeSchema", "true").parquet(path)

df1.unionByName(df2, allowMissingColumns=True)

from pyspark.sql.types import StructType
def align(df, schema: StructType):
    for field in schema.fields:
        if field.name in df.columns:
            df = df.withColumn(field.name, F.col(field.name).cast(field.dataType))
        else:
            df = df.withColumn(field.name, F.lit(None).cast(field.dataType))
    return df.select([field.name for field in schema.fields])
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 10 | Writes files with the first schema. |
| 11 | Adds files with an extra column. |
| 14 | Reads all footers and unions the fields into one schema with `mergeSchema`. |
| 18 | Aligns the two in-memory DataFrames by name, filling missing columns with null. |

## Sample input

```text
v1: id, name
    1, Ada

v2: id, name, city
    2, Grace, NYC
```

## Expected output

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

- **Assuming `mergeSchema` is on by default**: it is false.
- **Appending whatever schema arrives**: readers break later.
- **Relying on column order**: `union` matches by position. Use `unionByName`.
- **Silently narrowing types**: decimal to double loses precision.
- **Dropping unknown columns without logging**: data disappears quietly.
- **No schema contract**: every consumer guesses.

## Performance tips

- `mergeSchema` reads every file footer; it is slower on huge tables.
- Prefer a canonical schema and cast on read.
- Keep a schema version in the table or path.
- Align columns once at ingestion, not in every downstream job.
- Test with old and new files together.

## Interview questions

1. How does Parquet schema evolution work?
2. Difference between `union` and `unionByName`?
3. What does `allowMissingColumns` do?
4. When is a schema change a migration instead of an evolution?
5. How would you enforce a schema contract?

## Practice exercises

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

Schema evolution handles new, missing, renamed and retyped columns. Use `mergeSchema`
for file unions, `unionByName` for DataFrames, and an explicit canonical schema for
contracts. Treat incompatible changes as migrations.

See also [Validate the incoming schema](../../cookbook.html#k-008) — to validate an incoming schema before trusting it.
