---
title: DataFrames and Schemas
summary: Understand Spark's table-like data structure, its column types, and how to define a schema.
minutes: 13
level: Beginner
tags: [pyspark, dataframe, schema]
---

## What is it?

A **DataFrame** is a distributed table: rows of data grouped into named columns, with a **schema** that describes each column's name and type. It looks like a pandas DataFrame, but the data can be spread across many machines.

A schema is made of `StructField` entries inside a `StructType`. Each field has a name, a type and a nullability flag.

You can write the same schema two ways — choose by where the schema will live:

| Form | Example | Best for |
| --- | --- | --- |
| **DDL string** | `"id INT, name STRING, salary DOUBLE"` | Concise, readable; easy to keep in a config file or pass as a `--schema` option. |
| **`StructType` / `StructField`** | `T.StructField("id", T.IntegerType(), False)` | Programmatic code: explicit nullability and metadata, built or changed in Python. |

Always import the types module as `T` — `from pyspark.sql import types as T` — and write
`T.StructType(...)`. Never use `from pyspark.sql.types import *`: it shadows Python built-ins.

## Why do we need it?

The schema tells Spark how to store, compare and compute values. If `salary` is a string, `salary > 100000` compares text, not numbers. If a column is marked "not nullable" and a null arrives, Spark raises an error.

Explicit schemas also make code faster and safer: Spark does not have to read the data once just to guess types.

## A simple real-world example

An HR file has these columns:

- employee id,
- name,
- department,
- salary.

The salary column should be a number, and id should never be empty. Writing that down as a schema prevents a bad file from silently producing nonsense.

## How it works

```diagram
{"name": "partitions", "caption": "One DataFrame is split into partitions, each processed independently.", "alt": "A DataFrame split into several partitions across executors"}
```

1. You describe the schema, or Spark infers it from Python objects.
2. Spark splits the rows into **partitions**.
3. Each executor holds some partitions.
4. Transformations are planned lazily; an action such as `show()` runs the job.


Rows are immutable: every transformation returns a new DataFrame with a new plan.

## PySpark syntax

```python
from pyspark.sql import types as T

schema = T.StructType([
    T.StructField("id", T.IntegerType(), False),
    T.StructField("name", T.StringType(), True),
])

df = spark.createDataFrame([(1, "Ada")], schema=schema)

# The same idea as a DDL string: shorter, and easy to store in config.
ddl_schema = "id INT, name STRING, salary DOUBLE"
schema_from_ddl = T.StructType.fromDDL(ddl_schema)  # a StructType, if you need one
```

Common types: `T.IntegerType`, `T.LongType`, `T.DoubleType`, `T.StringType`, `T.BooleanType`, `T.DateType`, `T.TimestampType`, `T.ArrayType`, `T.MapType`, `T.StructType`. Use `types as T`, never `from pyspark.sql.types import *`.

## Commonly used code

```python
from pyspark.sql import types as T

schema = T.StructType([
    T.StructField("id", T.IntegerType(), False),
    T.StructField("name", T.StringType(), True),
    T.StructField("department", T.StringType(), True),
    T.StructField("salary", T.DoubleType(), True),
])

data = [(1, "Ada", "Engineering", 120000.0), (2, "Bola", "Sales", 90000.0)]
df = spark.createDataFrame(data, schema=schema)
df.printSchema()
df.show()
print(df.columns)
print(df.dtypes)
print(df.count())
# Equivalent DDL form: schema="id INT, name STRING, department STRING, salary DOUBLE"
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports the types module as `T` (never `import *`). |
| 3 | Creates the top-level schema object. |
| 4 | Defines `id` as an integer that cannot be null. |
| 5 | Defines `name` as a nullable string. |
| 6 | Defines `department` as a nullable string. |
| 7 | Defines `salary` as a nullable double. |
| 8 | Ends the schema definition. |
| 10 | Creates two rows as tuples. |
| 11 | Builds a DataFrame using the explicit schema. |
| 12 | Prints the tree of column names and types. |
| 13 | Prints the rows as a table. |
| 14 | Prints just the column names. |
| 15 | Prints pairs of column name and Spark type. |
| 16 | Counts rows; this is an action and runs a job. |
| 17 | Shows the equivalent DDL string form of this schema. |

## Sample input

```text
rows:
(1, "Ada", "Engineering", 120000.0)
(2, "Bola", "Sales", 90000.0)

schema:
id          integer, not null
name        string
department  string
salary      double
```

## Expected output

```output
root
 |-- id: integer (nullable = false)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: double (nullable = true)

+---+----+-----------+--------+
| id|name| department|  salary|
+---+----+-----------+--------+
|  1| Ada|Engineering|120000.0|
|  2|Bola|      Sales| 90000.0|
+---+----+-----------+--------+

['id', 'name', 'department', 'salary']
[('id', 'int'), ('name', 'string'), ('department', 'string'), ('salary', 'double')]
2
```

## Common mistakes

- **Swapping arguments**: the signature is `createDataFrame(data, schema=None, ...)`. Pass the schema by keyword when in doubt.
- **Marking a column not nullable but loading nulls.** The job fails at runtime.
- **Letting Spark infer types from huge files.** Inference reads the data an extra time.
- **Mixing Python types in a column**, such as strings and ints in the same field. Spark picks one type and may convert or fail.
- **Forgetting that `df.dtypes` returns Spark type names**, not Python classes.
- **Assuming row order is preserved.** DataFrames have no guaranteed order; use `orderBy`.
- **Using `from pyspark.sql.types import *`.** It shadows Python built-ins. Use `from pyspark.sql import types as T` and write `T.StructType(...)`.

## Performance tips

- Provide an explicit schema when reading files: it avoids an extra pass and gives stable types.
- Prefer narrower types (`IntegerType` over `LongType` when values are small) to reduce memory.
- Reuse `df.schema` when writing one dataset in the same shape as another.
- Do not call `collect()` just to inspect a schema; `printSchema()` is enough.

## Interview questions

1. What is the difference between a DataFrame and an RDD?
2. Why is an explicit schema better than inference?
3. What does `nullable = false` mean in practice?
4. How do you change the type of a column?
5. What is a `StructType` and how does it relate to `StructField`?

## Practice exercises

```quiz
{
  "question": "Which method prints column names and types as a tree?",
  "options": ["df.show()", "df.columns", "df.printSchema()", "df.dtypes"],
  "answer": 2,
  "explanation": "printSchema() renders the schema as a tree with types and nullability. dtypes gives a short list of type names instead."
}
```

```exercise
{
  "title": "Define an orders schema",
  "prompt": "Create a schema with order_id (string, not null), amount (double) and status (string). Build two rows and print the schema.",
  "starter": "from pyspark.sql import types as T\n\nschema = T.StructType([\n    # add three fields\n])\n",
  "solution": "from pyspark.sql import types as T\n\nschema = T.StructType([\n    T.StructField(\"order_id\", T.StringType(), False),\n    T.StructField(\"amount\", T.DoubleType(), True),\n    T.StructField(\"status\", T.StringType(), True),\n])\ndf = spark.createDataFrame([(\"O-1\", 25.5, \"paid\"), (\"O-2\", 10.0, \"new\")], schema)\ndf.printSchema()",
  "explanation": "Each T.StructField needs a name, a type and a nullability flag. The row tuples must follow the field order. The DDL equivalent is \"order_id STRING, amount DOUBLE, status STRING\"."
}
```

## Summary

A DataFrame is a distributed table with a schema. The schema gives every column a name and a type, and controls nullability. Define it explicitly when you can: your code becomes faster, clearer and harder to break. For files specifically, [Schema inference and explicit schemas](../08-reading-and-writing-data/schema-inference-explicit-schemas.html) applies the same explicit-schema contract to CSV and JSON reads.
