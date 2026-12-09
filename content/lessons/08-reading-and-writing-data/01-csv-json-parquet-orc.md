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

Spark can read data from many file formats. The four you will use most are **CSV**,
**JSON**, **Parquet** and **ORC**.

- **CSV** is plain text with values separated by commas.
- **JSON** is text made of key-value objects, usually one object per line.
- **Parquet** is a binary, columnar format.
- **ORC** is a binary, columnar format that is common in Hive.

Each format is a different way to store the same table.

## Why do we need it?

Data arrives in different shapes. An export from a website is often CSV. An API response
is often JSON. A data lake usually stores Parquet. A Hive warehouse often stores ORC.

If you read a CSV when you meant to read Parquet, Spark may parse garbage or return all
columns as strings. Choosing the right reader and writer saves storage, time and bugs.

## A simple real-world example

An online shop has three copies of its orders:

- A CSV export from the checkout database.
- A JSON stream of order events from the payment service.
- A Parquet table in the data lake used by analysts.

The CSV is easy to open in a spreadsheet. The JSON keeps nested fields. The Parquet file
is the fastest to filter and aggregate because Spark reads only the needed columns.

## How it works

```text
Row formats (CSV, JSON)              Columnar formats (Parquet, ORC)
+----+---------+--------+          +----+---------+--------+
| id | amount  | status |          | id | amount  | status |
+----+---------+--------+          +----+---------+--------+
|  1 |  120.5  | paid   |          |  1 |  120.5  | paid   |
|  2 |   80.0  | pending|          |  2 |   80.0  | pending|
+----+---------+--------+          +----+---------+--------+
one row after another              each column stored together
```

- Row formats are easy to stream and easy for humans to read.
- Columnar formats store values of one column together. A query that needs only
  `amount` skips the other columns.
- Parquet and ORC also store the schema, statistics (min/max) and compression.
- CSV and JSON carry no schema. Spark must infer it or you must provide it.

### Row-based vs columnar: match the format to the access pattern

|  | Row-based (CSV, JSON, Avro) | Columnar (Parquet, ORC) |
| --- | --- | --- |
| Layout | One whole row after another | Values of one column stored together, in row groups |
| Strength | OLTP-style row writes and reads; text is human-readable; easy to stream and append | Analytics: scans, filters, aggregations |
| Schema | Not stored; infer it or supply it | Stored inside the file |
| Skipping work | Must read every field of every row | **Column pruning** (only needed columns are decoded) plus Parquet footer min/max statistics that skip whole row groups, e.g. `amount > 100` on a group whose max is 90 |

Rule of thumb: write operational records row-by-row all day, then land them as Parquet or ORC for analysis. Spark 4.3 also improves vectorized Parquet decoding, so columnar reads get faster without changing your code.

### Delta Lake and Iceberg sit on top of Parquet

Plain Parquet files are immutable. You cannot update one row, delete one row, or ask what the table looked like yesterday.

**Delta Lake** (the default table format on Databricks) and **Apache Iceberg** fix that by keeping Parquet (or ORC) data files plus a metadata layer on top:

- Delta stores an ACID transaction log in a `_delta_log` directory beside the data files. Instead of relying only on each file's footer metadata, Delta reads the log to know which files are live, enforces/commits schema changes, and supports updates, deletes and `MERGE`.
- Time travel falls out of the log: every commit is a version you can query again. Spark SQL accepts `table@v2` for a version and `table@20240115103000000` (17-digit `yyyyMMddHHmmssSSS`) for a timestamp, alongside `VERSION AS OF` / `TIMESTAMP AS OF`.
- Iceberg provides the same managed-table ideas (updates, deletes, schema evolution, time travel) with its own metadata tree, and can also sit on Parquet files.

Practical consequence: a "Parquet folder" you overwrite with `mode("overwrite")` is disposable data; a Delta or Iceberg **table** is a versioned dataset you can correct, audit and roll back, while Spark still gets column pruning and footer statistics from the underlying files.

Spark 4.3 can also read entries inside `tar`, `zip` and `7z` archives directly (opt-in). Enable it with `spark.sql.files.archive.reader.enabled=true`, then use the `archivePathFilter` reader option (a glob) to select which entries to read — no manual unzip step:

```python
spark.conf.set("spark.sql.files.archive.reader.enabled", "true")
df = spark.read.option("archivePathFilter", "*.parquet").parquet("data.zip")
```

## PySpark syntax

```python
# Readers
df = spark.read.csv(path)
df = spark.read.json(path)
df = spark.read.parquet(path)
df = spark.read.orc(path)

# Writers
df.write.csv(path)
df.write.json(path)
df.write.parquet(path)
df.write.orc(path)
```

Every reader and writer also accepts options.

```python
spark.read.csv(path, header=True, inferSchema=True)
df.write.mode("overwrite").option("compression", "snappy").parquet(path)

# Avro is another row-based format (binary, schema-carrying) for records in transit:
spark.read.format("avro").load(avro_path)
```

Delta time travel in SQL (the log in `_delta_log` makes old versions readable):

```sql
SELECT * FROM orders@v2;                          -- version 2, Spark 4.3 compact form
SELECT * FROM orders VERSION AS OF 2;             -- same thing, long form
SELECT * FROM orders@20240115103000000;           -- as of a timestamp (yyyyMMddHHmmssSSS)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1-3 | Imports file helpers and Spark functions. |
| 5-9 | Creates a temp folder and one path per format. |
| 11-14 | Writes a small CSV file with a header and two orders. |
| 16-18 | Writes JSON-lines events, one object per line. |
| 20 | Reads the CSV, skipping the header row and guessing column types from the data. |
| 21 | Reads the JSON lines (no header option; JSON has none). |
| 23-24 | Writes the orders as both Parquet and ORC, replacing any existing output. |
| 26 | Reads the Parquet files back; the schema comes from the files, not from guessing. |
| 27 | Filters rows with `amount > 100` and prints the result. |

## Sample input

```text
orders.csv
order_id,customer_id,amount,status
1,10,120.5,paid
2,11,80.0,pending

events.json (one object per line)
{"event_id": 1, "event_type": "view"}
{"event_id": 2, "event_type": "buy"}
```

## Expected output

```output
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|       1|         10| 120.5|  paid|
+--------+-----------+------+------+
```

## Common mistakes

- **Forgetting `header=True` on CSV**: the first data row becomes the column names.
- **Relying on `inferSchema=True` in production**: Spark reads the file twice and a few
  bad rows can turn a numeric column into a string.
- **Reading JSON with `multiLine` when it is not needed**: plain JSON lines should be read
  without it.
- **Writing CSV and expecting the schema to survive**: CSV has no types. `amount` comes
  back as a string.
- **Using `mode("overwrite")` on a path that holds other data**: the whole folder is
  replaced.
- **Mixing formats in one directory**: Spark reads files whose extension matches the
  format, but mixed schemas cause confusing errors.
- **Updating a plain Parquet folder in place**: Parquet files are immutable, so row updates and deletes fail or corrupt the dataset. Use a Delta Lake or Iceberg table when you need `MERGE`, updates, deletes or time travel.
- **Treating a Delta table as a plain Parquet folder**: the `_delta_log` directory is part of the table. Tools that ignore it will see stale or orphaned data files.

## Performance tips

- Use Parquet or ORC for analytics. They are compressed, columnar, and support predicate
  pushdown.
- Use CSV and JSON at the edges of the pipeline, then convert to Parquet.
- Filter and select before writing to reduce file size.
- Set a compression codec explicitly when the default is not what you want.
- Avoid one giant JSON object; JSON lines read in parallel.
- Spark 4.3 improves vectorized Parquet decoding; keep data in Parquet/ORC to benefit, and select only needed columns so pruning and footer statistics can skip the rest.
- Prefer Delta Lake (default on Databricks) or Iceberg tables for curated data: the transaction log on top of Parquet gives ACID commits, schema enforcement, updates/deletes/`MERGE` and time travel (`@vN`, `@timestamp`) without losing columnar speed.

## Interview questions

1. What is the main difference between CSV and Parquet?
2. Why does a Parquet read of one column avoid reading the others?
3. What does `inferSchema=True` do, and why can it be slow?
4. When would you choose ORC over Parquet?
5. Why can a CSV column that looks numeric arrive as a string in Spark?
6. Which access pattern suits row-based formats (CSV/JSON/Avro), and which suits columnar formats (Parquet/ORC)? Name two ways columnar reads skip work.
7. What does the Delta `_delta_log` add on top of Parquet files, and how do you query an old version with `@vN`?

## Practice exercises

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

CSV and JSON are row-based text formats that are easy to exchange but carry no schema;
row-based formats such as Avro suit row-at-a-time writes, while columnar Parquet and ORC
store the schema, compress well, and let Spark skip unneeded columns and row groups with
footer statistics. Delta Lake (Databricks default) and Apache Iceberg manage Parquet files
through a transaction log, adding ACID updates, deletes, `MERGE`, schema enforcement and
time travel. Read text at the edges, do the work in columnar formats. Next, [Managed vs external tables](managed-vs-external-tables.html) and [Spark SQL and temporary views](spark-sql-and-temp-views.html) show how files become queryable tables; runnable versions are Cookbook [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011) and [Create managed and external tables and compare them](../../cookbook.html#n-012).
