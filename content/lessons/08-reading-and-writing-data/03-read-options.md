---
title: Read Options
summary: Control how Spark parses files with separators, quotes, null markers, date formats and corrupt-record handling.
minutes: 15
level: Intermediate
tags: [spark, data-sources, csv, json, options, parsing]
---

## What is it?

Read options are key-value settings passed to `spark.read`. They tell Spark how to
interpret the bytes of a file: which character separates columns, what a quoted field
looks like, which text means null, and how to format dates.

```python
spark.read.csv(path, header=True, sep=";", nullValue="NULL")
```

## Why do we need it?

Real files are messy. A CSV exported in Europe uses `;` and writes decimals with commas.
A text field contains a comma, so it is wrapped in quotes. Missing values are written as
`"NULL"` or `"N/A"`. Dates are `15/01/2024`, not `2024-01-15`.

Without options, Spark misreads all of these. With the right options, the same file
parses correctly and bad rows are handled the way you choose.

## A simple real-world example

A finance team sends a monthly file:

```text
id;amount;created;note
1;1.200,50;15/01/2024;"invoice, paid"
2;NULL;16/01/2024;
```

- Columns are separated by `;`.
- The note contains a comma, so it is quoted.
- A missing amount is written as `NULL`.
- Dates are day/month/year.

You need `sep`, `quote`, `nullValue` and `dateFormat` to read it properly.

## How it works

```text
raw line ──▶ split on sep ──▶ unquote fields ──▶ map nullValue ──▶ parse types
                 │                 │                  │               │
              sep=";"          quote='"'        nullValue="NULL"  dateFormat="dd/MM/yyyy"
```

- The parser walks the file line by line (or the whole object with `multiLine`).
- Quoted fields may contain the separator and line breaks.
- After splitting, values equal to `nullValue` become null.
- Then each value is converted to the column type using the date and timestamp formats.
- In `PERMISSIVE` mode a bad row is kept with nulls. `DROPMALFORMED` drops it.
  `FAILFAST` raises an error.
- Spark 4.3 can skip unwanted folders with `ignoredPathSegmentRegex`. Reading
  `tar`/`zip`/`7z` archives is opt-in via `spark.sql.files.archive.reader.enabled`
  and `archivePathFilter`.
- `header` is a CSV option, not a JSON option: JSON uses `multiLine`, not `header`.

## PySpark syntax

```python
df = spark.read.csv(
    path,
    header=True,
    sep=",",
    quote='"',
    escape="\\",
    nullValue="",
    dateFormat="yyyy-MM-dd",
    timestampFormat="yyyy-MM-dd HH:mm:ss",
    mode="PERMISSIVE",          # or DROPMALFORMED, FAILFAST
    multiLine=False,
    encoding="UTF-8",
)

df = spark.read.json(
    path,
    multiLine=True,
    allowSingleQuotes=True,
    allowComments=True,
    mode="PERMISSIVE",
    columnNameOfCorruptRecord="_corrupt_record",
)
```

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
csv_path = os.path.join(tmp, "finance.csv")
bad_path = os.path.join(tmp, "bad-records")

with open(csv_path, "w") as f:
    f.write("id;amount;created;note\n")
    f.write("1;1.200,50;15/01/2024;\"invoice, paid\"\n")
    f.write("2;NULL;16/01/2024;\n")

df = spark.read.option("badRecordsPath", bad_path).csv(
    csv_path,
    header=True,
    sep=";",
    quote='"',
    nullValue="NULL",
    dateFormat="dd/MM/yyyy",
    mode="PERMISSIVE",
)
df.show(truncate=False)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 13 | Starts the CSV read with a `badRecordsPath` and keeps the result in `df`. |
| 14 | Passes `csv_path` as the file to read. |
| 15 | Uses the first row as column names (`header=True`). |
| 16 | Splits fields on `;` (`sep=";"`). |
| 17 | Treats `"` as the quote character. |
| 18 | Treats `NULL` as a missing value (`nullValue="NULL"`). |
| 19 | Parses dates as day/month/year (`dateFormat="dd/MM/yyyy"`). |
| 20 | Keeps malformed rows instead of failing the job (`mode="PERMISSIVE"`). |
| 22 | Shows the parsed DataFrame. |

## Sample input

```text
id;amount;created;note
1;1.200,50;15/01/2024;"invoice, paid"
2;NULL;16/01/2024;
```

## Expected output

```output
+---+--------+----------+-------------+
|id |amount  |created   |note         |
+---+--------+----------+-------------+
|1  |1.200,50|2024-01-15|invoice, paid|
|2  |null    |2024-01-16|null         |
+---+--------+----------+-------------+
```

## Common mistakes

- **Using the default comma separator on a semicolon file**: everything lands in one column.
- **Forgetting `quote`**: a comma inside a quoted field splits the row.
- **Assuming `"NULL"` is null automatically**: Spark only treats the configured
  `nullValue` (empty string by default) as null.
- **Wrong date format**: values silently become null.
- **Using `FAILFAST` in production without a quarantine path**: one bad row kills the job.
- **Setting `multiLine=True` for JSON lines**: it slows the read and can change the result.

## Performance tips

- Set only the options you need; each option adds parsing work.
- Prefer `FAILFAST` in tests and `PERMISSIVE` with `badRecordsPath` in production.
- Read JSON lines without `multiLine` so files can be split and read in parallel.
- Filter, select and convert to Parquet after the messy parse.
- Keep a small sample file and a unit test for every unusual format.

## Interview questions

1. What is the difference between `PERMISSIVE`, `DROPMALFORMED` and `FAILFAST`?
2. How do you read a CSV where commas appear inside quoted fields?
3. How do you parse a non-ISO date format?
4. What does `badRecordsPath` do?
5. Why is `multiLine=True` expensive for JSON?

## Practice exercises

```quiz
{
  "question": "A semicolon-separated CSV is read with default options. What happens?",
  "options": ["It parses correctly", "All fields land in one column", "Spark raises an error", "Only the header is read"],
  "answer": 1,
  "explanation": "The default separator is a comma, so the whole line is treated as a single field."
}
```

```exercise
{
  "title": "Read a custom CSV",
  "prompt": "Read a CSV that uses | as separator, has a header, treats the text NA as null and drops malformed rows.",
  "starter": "df = spark.read.csv(csv_path, ...)",
  "solution": "df = spark.read.csv(csv_path, header=True, sep=\"|\", nullValue=\"NA\", mode=\"DROPMALFORMED\")\ndf.show()",
  "explanation": "sep sets the delimiter, nullValue maps NA to null and DROPMALFORMED removes rows that cannot be parsed."
}
```

## Summary

Read options describe the file's real format. Set the separator, quote, null marker and
date formats to match the source, and choose a parse mode that fits: fail in tests,
collect bad records in production.

See also [Read options: separator, null marker and date format](../../cookbook.html#i-011) — to set separators and null markers when reading.
