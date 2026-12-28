---
title: Read Options
summary: Control how Spark parses files with separators, quotes, null markers, date formats and corrupt-record handling.
minutes: 15
level: Intermediate
tags: [spark, data-sources, csv, json, options, parsing]
---

## What is it?

Read options are key-value settings passed to `spark.read`. They tell Spark how to interpret the bytes of a file: which character separates columns, what a quoted field looks like, which text means null, and how to format dates.

## Example

A finance team sends a monthly CSV with `;` separators, a quoted note that contains a comma, `"NULL"` for a missing amount and day/month/year dates. Without the right options, Spark misreads all of it.

## How it works

- The parser splits each line on `sep`, respects `quote` so a quoted field can contain separators or line breaks, and maps values equal to `nullValue` to null.
- Values are then converted to column types using `dateFormat` and `timestampFormat`.
- Parse modes: `PERMISSIVE` keeps bad rows with nulls (and `badRecordsPath` saves them), `DROPMALFORMED` drops them, and `FAILFAST` raises an error.
- `header` is a CSV option; JSON uses `multiLine` instead. Plain JSON lines should be read without `multiLine` so files stay splittable.
- Spark 4.3 can skip folders with `ignoredPathSegmentRegex` and read `tar`, `zip` and `7z` archives when `spark.sql.files.archive.reader.enabled=true`, using `archivePathFilter`.

## Code

Input: a finance CSV using semicolons, a quoted note, a `NULL` marker and day/month/year dates.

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

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build temporary paths. |
| 4-6 | Creates a temp folder, the CSV path and a path for bad records. |
| 8 | Opens the CSV file for writing. |
| 9 | Writes the header line with semicolon separators. |
| 10 | Writes a row with a decimal comma and a quoted note containing a comma. |
| 11 | Writes a row with `NULL` as the amount. |
| 13 | Starts the CSV read with a `badRecordsPath` and keeps the result in `df`. |
| 14 | Passes `csv_path` as the file to read. |
| 15 | Uses the first row as column names (`header=True`). |
| 16 | Splits fields on `;` (`sep=";"`). |
| 17 | Treats `"` as the quote character. |
| 18 | Treats `NULL` as a missing value (`nullValue="NULL"`). |
| 19 | Parses dates as day/month/year (`dateFormat="dd/MM/yyyy"`). |
| 20 | Keeps malformed rows instead of failing the job (`mode="PERMISSIVE"`). |
| 22 | Shows the parsed DataFrame. |

Expected output:

```output
+---+--------+----------+-------------+
|id |amount  |created   |note         |
+---+--------+----------+-------------+
|1  |1.200,50|2024-01-15|invoice, paid|
|2  |null    |2024-01-16|null         |
+---+--------+----------+-------------+
```

## Common mistakes

- **Using the default comma separator on a semicolon file.** Everything lands in one column.
- **Assuming `"NULL"` is null automatically.** Only the configured `nullValue` (empty string by default) becomes null.
- **A wrong date format.** Values silently become null.
- **Setting `multiLine=True` for JSON lines.** It slows the read and can change the result.

## Practice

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

Read options describe the file's real format. Set the separator, quote, null marker and date formats to match the source, and choose a parse mode that fits: fail in tests, collect bad records in production.

See also [Read options: separator, null marker and date format](../../cookbook.html#i-011) — to set separators and null markers when reading.
