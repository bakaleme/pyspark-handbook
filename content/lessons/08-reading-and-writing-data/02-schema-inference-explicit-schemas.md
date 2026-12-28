---
title: Schema Inference and Explicit Schemas
summary: Let Spark guess column types or declare them yourself, and know the cost of each choice.
minutes: 15
level: Intermediate
tags: [spark, data-sources, schema, csv, json, types]
---

## What is it?

A **schema** describes the columns of a DataFrame: their names, types and whether they can be null. **Schema inference** means Spark looks at the data and guesses the schema. An **explicit schema** means you declare it in code with a `StructType` or a DDL string.

## Example

A bank exports transactions as CSV. The `account_number` column looks numeric but must stay text, because `"00123"` and `"123"` are different accounts. `amount` must be a double and `txn_time` a timestamp. With inference, Spark turns `account_number` into an integer and loses the leading zeros.

## How it works

- With `inferSchema=True`, Spark samples rows (all rows for CSV by default) and guesses types. It may read the file twice, and one string value in a numeric column widens the type to `string`.
- With an explicit schema, Spark converts each value to the declared type in one pass. Values that do not fit become `null` in permissive mode.
- Parquet and ORC do not need inference: the schema is stored in the files.
- Spark 4.3 adds a `TIME(p)` type (`T.TimeType()`) for clock-only values such as `09:30:00`. Declare it explicitly; CSV inference maps it to `timestamp` and JSON leaves it a `string`.
- Writing to a Delta table in Unity Catalog enforces the table schema. File writes have no such contract, so your explicit schema is the only guard.

## Code

Input: a small CSV with leading-zero account numbers, amounts and timestamps.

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

Expected output:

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

- **Inferring IDs, zip codes or phone numbers.** Leading zeros disappear; declare them as strings.
- **Forgetting `header=True`.** Spark treats the header line as data.
- **Declaring `IntegerType` for a value like `12.5`.** The value becomes `null`.
- **Changing a schema without a migration plan.** Downstream jobs break.

## Practice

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

Inference guesses types from the data; it is handy for exploration and risky for production. An explicit schema is a contract that keeps IDs as text, numbers as numbers and dates as dates, with one read instead of two.

See also [DataFrames and schemas](../04-pyspark-fundamentals/dataframes-and-schemas.html), where the schema itself is introduced.
