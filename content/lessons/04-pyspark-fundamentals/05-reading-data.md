---
title: Reading Data
summary: Load CSV, JSON and Parquet files with options and explicit schemas.
minutes: 13
level: Beginner
tags: [pyspark, input, csv, parquet]
---

## What is it?

`spark.read` is a **DataFrameReader**: it turns files into DataFrames. You choose a format (`csv`, `json`, `parquet`, `orc`, `text`), set options, and call `load(path)` or a shortcut such as `csv(path)`.

```python
df = spark.read.csv("/data/employees.csv", header=True, inferSchema=True)
```

## Why do we need it?

Every pipeline starts with input. Real files are messy: headers may be missing, separators differ, dates arrive as strings, and some rows are corrupt. Reading options decide how Spark interprets the bytes. Getting them wrong is the most common cause of "my column is named `_c0` and everything is a string".

## A simple real-world example

A shop exports `orders.csv` every night:

```text
order_id,customer_id,amount,status
O-1001,7,59.90,paid
O-1002,3,120.00,paid
```

The pipeline must read it with a header, treat `amount` as a number, and keep `order_id` as text.

## How it works

```diagram
{"name": "etl-pipeline", "caption": "Reading is the Extract step: files become a DataFrame.", "alt": "Data flows from source files into a DataFrame, then transform and load"}
```

1. `spark.read` creates a reader.
2. Options are stored on it.
3. `csv(path)` or `load(path)` builds a lazy DataFrame.
4. When an action runs, executors read the files, split by blocks, and parse rows.


With `inferSchema=True`, Spark reads the data once to guess types. With an explicit schema, it skips that pass. Spark 4.3 inference can also recognise `TIME` values in CSV and JSON text.

Path rules: a file path reads one file; a directory path reads every data file inside it. Spark ignores files starting with `_` or `.`.

Modern path conventions (the reader does not care which storage holds the bytes):

- Local learning files: `./data/employees.csv` or an absolute local path.
- Cloud object storage: `s3://my-bucket/raw/employees.csv` (or the equivalent `gs://` / `abfss://` path on other clouds).
- Databricks Unity Catalog Volumes: `/Volumes/workspace/default/raw/employees.csv` — the modern home for files on Databricks Free Edition.

Do not use `/FileStore/tables/` from legacy Community Edition tutorials: DBFS `/FileStore` is deprecated (and restricted on Serverless compute). Unity Catalog Volumes replace it.

Spark 4.3 also adds opt-in archive reading for CSV, JSON, Parquet and ORC: point the reader at a `.tar`, `.tar.gz`, `.zip` or `.7z` file and use the `archivePathFilter` option to select entries inside it, for example `.option("archivePathFilter", ".*\\.csv")`.

## PySpark syntax

```python
# Shortcuts (options must be set on the reader first)
spark.read.csv(path, header=True, inferSchema=True)
spark.read.json(path)                                   # JSON Lines: one object per line
spark.read.option("multiLine", "true").json(path)       # pretty-printed array/object
spark.read.parquet(path)
spark.read.text(path)

# Reader methods (same result, every step spelled out)
(spark.read
    .format("csv")
    .option("header", "true")
    .option("sep", ";")
    .schema(schema)
    .load(path))

# Same paths, other homes for the bytes
spark.read.csv("./data/employees.csv", header=True)                                  # local
spark.read.csv("s3://my-bucket/raw/employees.csv", header=True)                      # S3
spark.read.csv("/Volumes/workspace/default/raw/employees.csv", header=True)         # Unity Catalog Volume
```

Useful CSV options: `header`, `sep`, `inferSchema`, `nullValue`, `dateFormat`, `mode` (`PERMISSIVE`, `DROPMALFORMED`, `FAILFAST`).

Reader vs shortcut — same result, different clarity:

- Shortcut: `spark.read.csv(path, header=True)` sets options on the reader, then calls the format shortcut. Fine for one or two options.
- Explicit reader: `spark.read.format("csv").option("header", "true").option("sep", ";").load(path)` spells out every step. Prefer this when there are many options, the format name is not obvious, or a teammate must see exactly what was set.
- In both forms, options belong on the `DataFrameReader` **before** the load: `csv(path)` already returns a DataFrame, so `.option(...)` after it is an error.

JSON guidance:

- `multiLine=False` (the default): JSON Lines — one complete JSON object per line, e.g. `{"id": 1, "name": "Ada"}`. This is the default for most log and export files.
- `multiLine=True`: a single pretty-printed JSON array or object spread over many lines. Spark must read the whole value as one record, so it costs more.
- `header` is a **CSV** option, not a JSON option. Passing `.option("header", "true")` while reading JSON (a habit from older notebooks) does nothing useful and hides real options such as `multiLine`.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
employees.csv (inside the written folder)

id,name,department,salary
1,Ada,Engineering,120000.0
2,Bola,Sales,90000.0
```

## Expected output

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

- **Putting options after the format shortcut.** `spark.read.csv(path).option(...)` fails: `csv(path)` already returns a DataFrame. Set options on the reader first.
- **Forgetting `header=True`.** Columns become `_c0`, `_c1`, ...
- **Using `inferSchema=True` on production data.** It reads the files an extra time and can guess `string` for a numeric column with one bad value.
- **Mismatched schema.** Column order in the schema must match the file when there is no header mapping.
- **Reading a single part file instead of the output folder.** You may miss most of the data.
- **Assuming corrupt rows are dropped.** By default they become nulls (`PERMISSIVE`). Use `FAILFAST` during development.
- **Passing `header` while reading JSON.** `header` is a CSV option. For JSON choose `multiLine=False` (JSON Lines, the default) or `multiLine=True` (one pretty-printed array/object).
- **Using `/FileStore/tables/` from old Community Edition tutorials.** That DBFS path is deprecated; on modern Databricks use a Unity Catalog Volume such as `/Volumes/workspace/default/raw/...`.
- **Reading pretty-printed JSON without `multiLine=True`.** Each line is not a complete object, so rows come back null or fail to parse.

## Performance tips

- Provide an explicit schema.
- Prefer Parquet or ORC for repeated reads: columnar, compressed and typed.
- Select only the columns you need right after reading; Spark can skip the rest.
- Push filters on partition columns so Spark reads fewer files (covered in the performance module).
- Read compressed files (`.gz`, `.snappy`, `.zst`) directly; Spark decompresses transparently.

## Interview questions

1. What is the difference between `spark.read.csv(path)` and `spark.read.format("csv").load(path)`?
2. What does `inferSchema` cost, and why avoid it in production?
3. Why is Parquet usually faster than CSV?
4. How do you handle malformed rows?
5. What happens when the path is a directory?
6. When do you set `multiLine=True` for JSON, and why is `header` the wrong option there?
7. Where do files live on modern Databricks instead of `/FileStore/tables/`?

## Practice exercises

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

Reading data is choosing a format, the right options and a schema — on the reader, before the load. Explicit schemas make reads faster and more predictable, and modern paths (local, `s3://...`, Unity Catalog Volumes) all feed the same reader. Once the DataFrame exists, the rest of the pipeline treats the file as a table.

See also [Read a CSV file with header and inferred schema](../../cookbook.html#i-001) — to read a CSV file step by step.
