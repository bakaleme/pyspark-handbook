---
title: Data Lakes and Warehouses
summary: Learn where raw files, curated tables and analytics queries live, and why lakehouses combine them.
minutes: 13
level: Beginner
tags: [data-engineering, data-lake, warehouse, lakehouse]
---

## What is it?

A **data lake** stores raw data as files (JSON, CSV, Parquet) in cheap object storage.
It accepts anything and applies a schema when you read.

A **data warehouse** stores structured tables with a schema, optimized for SQL analytics.

```text
lake:      files + schema-on-read
warehouse: tables + schema-on-write
```

A **lakehouse** adds warehouse-style tables and governance on top of lake storage.

## Why do we need it?

Teams collect far more data than a warehouse wants to store cheaply, but analysts still
need fast, trustworthy tables. The lake holds everything raw; the warehouse serves clean,
fast queries. Understanding both helps you decide where a dataset should live and who
should read it.

## A simple real-world example

A media company:

- stores raw click events and video files in a lake,
- curates daily watch tables,
- loads those tables into a warehouse for dashboards,
- keeps the raw events for a year so models can be retrained.

```python
raw = spark.read.json("s3://bucket/raw/events/")
curated = raw.select("event_id", "user_id", "event_type").dropna()
curated.write.mode("overwrite").parquet("s3://bucket/curated/events/")
curated.show(3, truncate=False)
```

## How it works

| Feature | Data lake | Data warehouse |
| --- | --- | --- |
| Storage | object store / HDFS | managed database storage |
| Schema | on read | on write |
| Data types | any file | structured tables |
| Cost | low per TB | higher per TB |
| Users | engineers and ML | analysts and BI |
| Query speed | depends on engine | optimized SQL |
| Governance | you add it | built in |

A common pattern is the **medallion architecture**:

- **Bronze**: raw data exactly as received.
- **Silver**: cleaned, deduplicated, joined.
- **Gold**: business-level aggregates for dashboards.

```diagram
{"name": "etl-pipeline", "caption": "Raw files land in the lake, get refined into curated tables, and serve analytics.", "alt": "Data moving from raw lake files to curated tables to analytics"}
```

Lakehouse table formats such as Delta Lake, Apache Iceberg and Apache Hudi add ACID
transactions, schema enforcement and time travel to files in a lake.

## PySpark syntax

Spark reads and writes both worlds: files from a lake, and tables through a catalog or
JDBC.

```python
df = spark.read.parquet("s3://bucket/curated/events/")
df.write.mode("overwrite").parquet("s3://bucket/gold/event_counts/")
df.write.format("jdbc").option("url", "jdbc:postgresql://warehouse:5432/analytics").save()
```

## Commonly used code

```python
raw = spark.read.json("s3://bucket/raw/events/")
curated = raw.select("event_id", "user_id", "event_type").dropna()
curated.write.mode("overwrite").parquet("s3://bucket/curated/events/")
curated.show(3, truncate=False)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Reads raw JSON events from the lake. |
| 2 | Keeps three useful columns and drops rows with missing values. |
| 3 | Writes the curated table back to the lake as Parquet. |
| 4 | Prints three rows to check the result. |

## Sample input

```text
{"event_id": "e1", "user_id": "u1", "event_type": "click"}
{"event_id": "e2", "user_id": "u2", "event_type": "view"}
{"event_id": "e3", "user_id": null, "event_type": "click"}
```

## Expected output

```output
+--------+-------+----------+
|event_id|user_id|event_type|
+--------+-------+----------+
|e1      |u1     |click     |
|e2      |u2     |view      |
+--------+-------+----------+
```

## Common mistakes

- **Calling a folder of random files a lake**: without cataloging and governance it is just
  a swamp.
- **Loading raw data straight into dashboards**: users see duplicates and bad types.
- **Ignoring small files**: thousands of tiny files slow every downstream read.
- **No retention policy**: storage grows forever with no owner.
- **Assuming a warehouse is always better**: cost and data variety matter.

## Performance tips

- Use columnar formats such as Parquet for curated data.
- Partition by low-cardinality columns such as date.
- Compact small files regularly.
- Keep raw data uncompressed only when a format requires it; otherwise compress.
- Use the warehouse for repeated small queries and Spark for large transformations.

## Interview questions

1. What is schema-on-read, and where does it apply?
2. When would you keep data in a lake instead of a warehouse?
3. What problem does a lakehouse solve?
4. What are bronze, silver and gold layers?
5. How does partitioning improve lake queries?

## Practice exercises

```quiz
{
  "question": "Which storage pattern applies the schema when data is read?",
  "options": ["Data warehouse", "Data lake", "OLTP database", "CSV only"],
  "answer": 1,
  "explanation": "A lake stores raw files and interprets them at read time. A warehouse enforces the schema on write."
}
```

```exercise
{
  "title": "Curate events from a lake path",
  "prompt": "Read raw JSON events, keep event_id and event_type, drop nulls, and write Parquet to a curated path.",
  "starter": "raw = spark.read.json(\"s3://bucket/raw/events/\")\n# select, clean, write",
  "solution": "raw = spark.read.json(\"s3://bucket/raw/events/\")\ncurated = raw.select(\"event_id\", \"event_type\").dropna()\ncurated.write.mode(\"overwrite\").parquet(\"s3://bucket/curated/events/\")",
  "explanation": "The curated table keeps only the needed columns and complete rows, then overwrites the previous version."
}
```

## Summary

Lakes hold cheap raw files with schema-on-read. Warehouses hold structured tables with
schema-on-write and fast SQL. Most companies use both, often with bronze, silver and gold
layers, and lakehouse formats bring warehouse features to lake storage. Spark reads and
writes across all of them.

See also [CSV, JSON, Parquet and ORC](../08-reading-and-writing-data/csv-json-parquet-orc.html) — for the file formats that land in a lake.
