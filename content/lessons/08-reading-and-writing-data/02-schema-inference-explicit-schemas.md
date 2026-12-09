---
title: Schema Inference and Explicit Schemas
summary: Let Spark guess column types or declare them yourself, and know the cost of each choice.
minutes: 15
level: Intermediate
tags: [spark, data-sources, schema, csv, json, types]
---

## What is it?

A **schema** describes the columns of a DataFrame: their names, types and whether they
can be null.

**Schema inference** means Spark looks at the data and guesses the schema. An
**explicit schema** means you declare it in code with a `StructType` or a DDL string.

```python
# inferred
df = spark.read.csv(path, header=True, inferSchema=True)

# explicit
df = spark.read.csv(path, header=True, schema="id INT, amount DOUBLE")
```

## Why do we need it?

Inference is convenient while exploring. It is risky in production:

- A column of IDs like `"01234"` becomes an integer and loses the leading zero.
- One malformed row can turn a numeric column into a string.
- Spark reads the file twice: once to sample, once to load.
- Two runs can produce different schemas if the data changes.

An explicit schema is a contract. You decide the types, and bad data fails loudly instead
of silently changing the shape of your table.

## A simple real-world example

A bank exports transactions as CSV. The `account_number` column looks numeric but must
stay text, because `"00123"` and `"123"` are different accounts. The `amount` column must
be a decimal, and `txn_time` must be a timestamp.

With inference, Spark turns `account_number` into an integer. With an explicit schema,
the account stays `"00123"` and the amount really is a number.

## How it works

```text
inferSchema=True
  file ──▶ sample rows ──▶ guess types ──▶ read whole file ──▶ DataFrame
              (extra pass)                  (may differ)

explicit schema
  schema + file ──────────────────────▶ read once ──────────▶ DataFrame
                                      (bad rows go to null or fail)
```

- With inference, Spark samples rows (all rows for CSV by default) and merges the types it
  finds. A string value in a numeric column widens the type to `string`.
- With an explicit schema, Spark converts each value to the declared type. Values that do
  not fit become `null` in permissive mode.
- JSON inference is especially expensive because it reads all files to merge keys.
- Parquet and ORC do not need inference: the schema is stored in the files.
- **Spark 4.3 `TIME`:** Spark 4.3 adds a `TIME(p)` type (`T.TimeType()` in PySpark) for
  clock-only values such as `09:30:00`. Do not assume inference picks it: in local PySpark
  4.3.0, CSV inference maps `09:30:00` to `timestamp` and JSON inference leaves it a
  `string`. Declare `TIME` explicitly when a column must be a time, and check `printSchema()`.
- **Writing enforces the target schema on Delta / Unity Catalog.** When you write to a
  Delta Lake table in Unity Catalog, the table's schema is enforced on write: a missing,
  extra, or wrongly typed column is rejected rather than silently changing the table
  (unless you deliberately enable schema evolution). File writes (CSV/Parquet paths) have
  no such contract — the explicit schema you read with is your only guard.

## PySpark syntax

```python
from pyspark.sql import types as T

schema = T.StructType([
    T.StructField("id", T.IntegerType(), False),
    T.StructField("name", T.StringType(), True),
    T.StructField("amount", T.DoubleType(), True),
    T.StructField("txn_time", T.TimestampType(), True),
])

df = spark.read.csv(path, header=True, schema=schema)

# DDL string, shorter and easy to keep in a config file
df = spark.read.csv(path, header=True, schema="id INT, name STRING, amount DOUBLE, txn_time TIMESTAMP")

# Spark 4.3 TIME columns: declare the type, do not rely on CSV/JSON inference to find it
time_schema = T.StructType([
    T.StructField("id", T.IntegerType(), False),
    T.StructField("shift_start", T.TimeType(), True),
])
```

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
csv_path = os.path.join(tmp, "transactions.csv")

with open(csv_path, "w") as f:
    f.write("account_number,amount,txn_time\n")
    f.write("00123,50.0,2024-01-15 10:30:00\n")
    f.write("00456,75.5,2024-01-15 11:00:00\n")

guessed = spark.read.csv(csv_path, header=True, inferSchema=True)
guessed.printSchema()

schema = "account_number STRING, amount DOUBLE, txn_time TIMESTAMP"
typed = spark.read.csv(csv_path, header=True, schema=schema)
typed.printSchema()
typed.show(truncate=False)

# reuse an existing DataFrame's schema
same_shape = spark.createDataFrame([], typed.schema)
```

## Line-by-line explanation

Lines refer to the `## Commonly used code` block above.

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build a throwaway CSV path. |
| 4-5 | Creates a temp folder and the full CSV path inside it. |
| 7 | Opens the file for writing. |
| 8 | Writes the header line: account, amount, timestamp. |
| 9-10 | Writes two data rows; account numbers keep leading zeros as text. |
| 12 | Reads the CSV with `inferSchema=True`; Spark guesses the types. |
| 13 | Prints the guessed schema — `account_number` has become an integer. |
| 15 | Declares the wanted types as a DDL string (the explicit contract). |
| 16 | Reads the same file with the declared schema; no guessing pass. |
| 17 | Prints the typed schema so you can confirm `account_number` is a string. |
| 18 | Shows the rows with `truncate=False` so full values are visible. |
| 20 | Comment: reuse an existing DataFrame's schema for a new empty one. |
| 21 | Creates an empty DataFrame with exactly `typed.schema`. |

## Sample input

```text
account_number,amount,txn_time
00123,50.0,2024-01-15 10:30:00
00456,75.5,2024-01-15 11:00:00
```

## Expected output

```output
root
 |-- account_number: integer (nullable = true)
 |-- amount: double (nullable = true)
 |-- txn_time: timestamp (nullable = true)

root
 |-- account_number: string (nullable = true)
 |-- amount: double (nullable = true)
 |-- txn_time: timestamp (nullable = true)

+--------------+------+-------------------+
|account_number|amount|           txn_time|
+--------------+------+-------------------+
|         00123|  50.0|2024-01-15 10:30:00|
|         00456|  75.5|2024-01-15 11:00:00|
+--------------+------+-------------------+
```

## Common mistakes

- **Inferring IDs, zip codes or phone numbers**: leading zeros disappear. Declare them
  as strings.
- **Forgetting `header=True`**: Spark treats the header line as data.
- **Using `inferSchema` on huge JSON**: Spark reads everything to merge keys.
- **Declaring `IntegerType` for a value like `12.5`**: the value becomes `null`.
- **Trusting a date string**: declare `DateType` or `TimestampType` and match the format.
- **Changing a schema without a migration plan**: downstream jobs break.

## Performance tips

- Prefer an explicit schema: one pass over the data and stable types.
- Keep the DDL schema in a config file so readers and writers share it.
- For Parquet and ORC, let the file provide the schema.
- When exploring, infer on a sample first, then fix the schema.
- Cast after reading only when you must; casting is another pass over the rows.

## Interview questions

1. What are the trade-offs of `inferSchema=True`?
2. Why does a zip code sometimes become an integer?
3. What happens to a value that does not match an explicit schema type?
4. How do Parquet and CSV differ in how they provide a schema?
5. How would you enforce a schema contract across a pipeline?

## Practice exercises

```quiz
{
  "question": "Why can inferSchema=True be dangerous for an account number column?",
  "options": ["It drops the column", "It may convert text with leading zeros to an integer", "It always returns null", "It duplicates rows"],
  "answer": 1,
  "explanation": "Inference sees digits and chooses a numeric type. Values such as \"00123\" lose their leading zeros."
}
```

```exercise
{
  "title": "Declare a transaction schema",
  "prompt": "Read transactions.csv with account_number as string, amount as double and txn_time as timestamp.",
  "starter": "schema = \"...\"\ndf = spark.read.csv(csv_path, header=True, schema=schema)",
  "solution": "schema = \"account_number STRING, amount DOUBLE, txn_time TIMESTAMP\"\ndf = spark.read.csv(csv_path, header=True, schema=schema)\ndf.printSchema()",
  "explanation": "The DDL string declares each type. Spark converts the text once while reading."
}
```

## Summary

Inference guesses types by sampling the data. It is handy for exploration and risky for
production. An explicit schema is a contract that keeps IDs as text, numbers as numbers
and dates as dates, with one read instead of two. This builds directly on
[DataFrames and schemas](../04-pyspark-fundamentals/dataframes-and-schemas.html), where the schema itself is introduced.
