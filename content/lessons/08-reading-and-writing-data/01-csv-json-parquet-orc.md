---
title: CSV, JSON, Parquet and ORC
summary: Read and write the four file formats you meet most often in Spark, and know when each one fits.
minutes: 16
level: Intermediate
tags: [spark, data-sources, file-formats, csv, json, parquet, orc]
video: row-vs-columnar-delta
videoCaption: "Same table, three ways to store it"
chapters:
  - { time: 0, label: "Same table, three ways to store it" }
  - { time: 4, label: "Row-based CSV" }
  - { time: 11, label: "SELECT SUM(amount) scans every byte" }
  - { time: 17, label: "Columnar Parquet" }
  - { time: 24, label: "Scan only amount; skip the other columns" }
  - { time: 31, label: "Bytes read drop sharply" }
  - { time: 37, label: "Delta adds _delta_log above Parquet files" }
  - { time: 42, label: "Commits point to immutable files" }
---

## What is it?

Spark reads and writes many file formats. Four common ones are **CSV** (plain comma-separated text), **JSON** (key-value text, usually one object per line), **Parquet** (binary columnar) and **ORC** (binary columnar, common in Hive).

## Example

An online shop has three copies of its orders: a CSV export from checkout, a JSON stream of payment events and a Parquet table in the data lake. CSV is easy to open, JSON keeps nested fields, and Parquet is fastest to filter because Spark reads only the needed columns.

## How it works

- Row formats (CSV, JSON, Avro) store one row after another. They are human-readable but carry no schema, so Spark infers it or you supply it.
- Columnar formats (Parquet, ORC) store values of one column together. A query reading `amount` skips other columns, and footer min/max statistics skip whole row groups. They store the schema, statistics and compression.
- Plain Parquet files are immutable. Delta Lake keeps Parquet data plus a transaction log in `_delta_log`, adding updates, deletes, `MERGE`, schema enforcement and time travel (`orders@v2`). Iceberg adds the same ideas.
- Spark 4.3 can read `tar`, `zip` and `7z` archives when `spark.sql.files.archive.reader.enabled=true`, selecting entries with `archivePathFilter`.

## Code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
csv_path = os.path.join(tmp, "orders.csv")
json_path = os.path.join(tmp, "events.json")
parquet_path = os.path.join(tmp, "orders.parquet")
orc_path = os.path.join(tmp, "orders.orc")

with open(csv_path, "w") as f:
    f.write("order_id,customer_id,amount,status\n")
    f.write("1,10,120.5,paid\n")
    f.write("2,11,80.0,pending\n")

with open(json_path, "w") as f:
    f.write('{"event_id": 1, "event_type": "view"}\n')
    f.write('{"event_id": 2, "event_type": "buy"}\n')

orders = spark.read.csv(csv_path, header=True, inferSchema=True)
events = spark.read.json(json_path)

orders.write.mode("overwrite").parquet(parquet_path)
orders.write.mode("overwrite").orc(orc_path)

back = spark.read.parquet(parquet_path)
back.filter(F.col("amount") > 100).show()
```

| Line | What it does |
| --- | --- |
| 1-3 | Imports file helpers and Spark functions. |
| 5-9 | Creates a temp folder and one path per format. |
| 11-14 | Writes a small CSV file with a header and two orders. |
| 16-18 | Writes JSON-lines events, one object per line. |
| 20 | Reads the CSV, skipping the header row and guessing column types from the data. |
| 21 | Reads the JSON lines (JSON has no header option). |
| 23-24 | Writes the orders as both Parquet and ORC, replacing any existing output. |
| 26 | Reads the Parquet files back; the schema comes from the files, not from guessing. |
| 27 | Filters rows with `amount > 100` and shows the result. |

Expected output:

```output
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|       1|         10| 120.5|  paid|
+--------+-----------+------+------+
```

## Common mistakes

- **Forgetting `header=True` on CSV.** The first data row becomes the column names.
- **Relying on `inferSchema=True` in production.** Spark reads the file twice, and one bad row can turn a numeric column into a string.
- **Writing CSV and expecting the schema to survive.** CSV has no types, so `amount` comes back as a string.
- **Using `mode("overwrite")` on a shared folder.** The whole folder is replaced.

## Practice

```quiz
{
  "question": "Which format stores the schema inside the files?",
  "options": ["CSV", "JSON lines", "Parquet", "Plain text"],
  "answer": 2,
  "explanation": "Parquet (and ORC) store the schema, statistics and compression metadata in the file itself, so Spark does not have to guess types."
}
```

```exercise
{
  "title": "Convert a CSV to Parquet",
  "prompt": "Read orders.csv with a header, write it to a Parquet folder, then read it back and show only the paid rows.",
  "starter": "orders = spark.read.csv(csv_path, ...)\n# write and read back here",
  "solution": "orders = spark.read.csv(csv_path, header=True, inferSchema=True)\norders.write.mode(\"overwrite\").parquet(parquet_path)\nback = spark.read.parquet(parquet_path)\nback.filter(\"status = 'paid'\").show()",
  "explanation": "Parquet keeps the types, so the read-back DataFrame has the same schema as the original."
}
```

## Summary

CSV and JSON are row-based text formats that are easy to exchange but carry no schema. Parquet and ORC are columnar, store the schema and let Spark skip unneeded columns and row groups. Delta Lake and Iceberg add a transaction log for updates, deletes, `MERGE` and time travel.

See also [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011) and [Create managed and external tables and compare them](../../cookbook.html#n-012) for runnable versions.
