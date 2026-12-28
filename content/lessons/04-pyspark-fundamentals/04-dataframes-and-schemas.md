---
title: DataFrames and Schemas
summary: Understand Spark's table-like data structure, its column types, and how to define a schema.
minutes: 13
level: Beginner
tags: [pyspark, dataframe, schema]
---

## What is it?

A **DataFrame** is a distributed table: rows of data grouped into named columns, with a **schema** that describes each column's name and type. A schema is made of `StructField` entries inside a `StructType`, each with a name, a type and a nullability flag. You can write it as a compact DDL string or programmatically with `StructType` and `StructField`.

## Example

An HR file has employee id, name, department and salary. The salary column should be a number and the id should never be empty. Writing that down as a schema prevents a bad file from silently producing nonsense.

## How it works

```diagram
{"name": "partitions", "caption": "One DataFrame is split into partitions, each processed independently.", "alt": "A DataFrame split into several partitions across executors"}
```

1. You describe the schema, or Spark infers it from Python objects.
2. Spark splits the rows into **partitions**.
3. Each executor holds some partitions.
4. Transformations are planned lazily; an action such as `show()` runs the job.

Rows are immutable: every transformation returns a new DataFrame with a new plan.

A schema tells Spark how to store and compare values: if `salary` is a string, `salary > 100000` compares text, not numbers. Explicit schemas also skip a type-guessing pass. Import types as `T` (`from pyspark.sql import types as T`) and write `T.StructType(...)`; never use `from pyspark.sql.types import *`, which shadows Python built-ins.

## Code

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

Expected output:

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

- **Swapping arguments.** The signature is `createDataFrame(data, schema=None, ...)`; pass the schema by keyword when in doubt.
- **Marking a column not nullable but loading nulls.** The job fails at runtime.
- **Letting Spark infer types from huge files.** Inference reads the data an extra time.
- **Using `from pyspark.sql.types import *`.** It shadows Python built-ins; import `types as T` instead.

## Practice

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

A DataFrame is a distributed table with a schema that gives every column a name, type and nullability. Define it explicitly when you can: your code becomes faster, clearer and harder to break. For files specifically, [Schema inference and explicit schemas](../08-reading-and-writing-data/schema-inference-explicit-schemas.html) applies the same explicit-schema contract to CSV and JSON reads.
