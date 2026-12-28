---
title: Reading Data
summary: Load CSV, JSON and Parquet files with options and explicit schemas.
minutes: 13
level: Beginner
tags: [pyspark, input, csv, parquet]
---

## What is it?

`spark.read` is a **DataFrameReader**: it turns files into DataFrames. You choose a format (`csv`, `json`, `parquet`, `orc`, `text`), set options, then call `load(path)` or a shortcut such as `csv(path)`.

## Example

A shop exports `orders.csv` every night with a header row. The pipeline must read it with a header, treat `amount` as a number and keep `order_id` as text.

## How it works

```diagram
{"name": "etl-pipeline", "caption": "Reading is the Extract step: files become a DataFrame.", "alt": "Data flows from source files into a DataFrame, then transform and load"}
```

1. `spark.read` creates a reader.
2. Options are stored on it.
3. `csv(path)` or `load(path)` builds a lazy DataFrame.
4. When an action runs, executors read the files, split by blocks, and parse rows.

With `inferSchema=True`, Spark reads the data once to guess types; an explicit schema skips that pass.

A file path reads one file; a directory reads every data file inside it, ignoring files starting with `_` or `.`. Modern paths include local files, cloud storage (`s3://...`, `gs://...`, `abfss://...`) and Unity Catalog Volumes (`/Volumes/workspace/default/raw/...`); legacy `/FileStore/tables/` paths are deprecated.

Options belong on the reader before the load: `csv(path)` already returns a DataFrame, so `.option(...)` after it fails. For JSON, `multiLine=False` (the default) means JSON Lines and `multiLine=True` reads a pretty-printed array or object; `header` is a CSV-only option.

## Code

The code writes a small employees CSV to a temp folder, then reads it back with an explicit schema.

```python
import tempfile

from pyspark.sql.types import StructType, StructField, IntegerType, StringType, DoubleType

path = tempfile.mkdtemp() + "/employees.csv"
rows = [(1, "Ada", "Engineering", 120000.0), (2, "Bola", "Sales", 90000.0)]
spark.createDataFrame(rows, ["id", "name", "department", "salary"]).write.mode("overwrite").option("header", True).csv(path)

schema = StructType([
    StructField("id", IntegerType(), True),
    StructField("name", StringType(), True),
    StructField("department", StringType(), True),
    StructField("salary", DoubleType(), True),
])

df = spark.read.option("header", True).schema(schema).csv(path)
df.printSchema()
df.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports `tempfile`, so the demo folder is created fresh on any machine. |
| 3 | Imports the schema classes. |
| 5 | Creates a new temporary folder and names the CSV path inside it. |
| 6 | Defines two rows as tuples. |
| 7 | Writes them as CSV with a header, overwriting old files. Spark writes a folder of part files. |
| 9 | Starts an explicit schema. |
| 10-13 | Declares `id`, `name`, `department` and `salary` with their types. |
| 14 | Ends the schema. |
| 16 | Reads the folder back: header on, schema applied, CSV format. |
| 17 | Prints the resulting schema. |
| 18 | Shows the rows. |

Expected output:

```output
root
 |-- id: integer (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: double (nullable = true)

+---+----+-----------+--------+
| id|name| department|  salary|
+---+----+-----------+--------+
|  1| Ada|Engineering|120000.0|
|  2|Bola|      Sales| 90000.0|
+---+----+-----------+--------+
```

## Common mistakes

- **Putting options after the format shortcut.** `spark.read.csv(path).option(...)` fails because `csv(path)` already returns a DataFrame.
- **Forgetting `header=True`.** Columns become `_c0`, `_c1`, and so on.
- **Using `inferSchema=True` in production.** It reads files an extra time and can guess `string` for one bad numeric value.
- **Passing `header` while reading JSON.** It does nothing; use `multiLine` instead.

## Practice

```quiz
{
  "question": "Where must CSV options such as header be applied?",
  "options": ["After spark.read.csv(path)", "On the DataFrame returned by csv()", "On the DataFrameReader before csv()", "In the SparkSession only"],
  "answer": 2,
  "explanation": "Options belong to the reader: spark.read.option(\"header\", True).csv(path). Once csv() returns a DataFrame, the reader is gone."
}
```

```exercise
{
  "title": "Read a JSON file with a schema",
  "prompt": "Given a path variable and a StructType named schema, write one expression that reads the JSON file using that schema.",
  "starter": "# path and schema already exist\nresult = ",
  "solution": "result = spark.read.schema(schema).json(path)",
  "explanation": "The reader applies the schema while parsing, so no inference pass is needed. json() accepts the path directly."
}
```

## Summary

Reading data is choosing a format, the right options and a schema on the reader, before the load. Explicit schemas make reads faster and more predictable, and local paths, `s3://...` and Unity Catalog Volumes all feed the same reader.

See also [Read a CSV file with header and inferred schema](../../cookbook.html#i-001) — to read a CSV file step by step.
