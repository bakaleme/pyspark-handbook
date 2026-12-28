---
title: Data Lakes and Warehouses
summary: Learn where raw files, curated tables and analytics queries live, and why lakehouses combine them.
minutes: 13
level: Beginner
tags: [data-engineering, data-lake, warehouse, lakehouse]
---

## What is it?

A **data lake** stores raw data as files in cheap object storage and applies a schema when you read. A **data warehouse** stores structured tables with a schema, optimized for SQL analytics. A **lakehouse** adds warehouse-style tables and governance on top of lake storage.

## Example

A media company stores raw click events and video files in a lake, curates daily watch tables, and loads those into a warehouse for dashboards while keeping raw events for model training.

## How it works

- Lakes use schema-on-read, accept any file, cost less per TB, and serve engineers and ML teams.
- Warehouses use schema-on-write, hold structured tables, have built-in governance, and serve fast SQL for analysts and BI.
- The **medallion architecture** refines data in three layers: **Bronze** (raw as received), **Silver** (cleaned, deduplicated, joined) and **Gold** (business-level aggregates for dashboards).
- Lakehouse formats such as Delta Lake, Apache Iceberg and Apache Hudi add ACID transactions, schema enforcement and time travel to lake files.

```diagram
{"name": "etl-pipeline", "caption": "Raw files land in the lake, get refined into curated tables, and serve analytics.", "alt": "Data moving from raw lake files to curated tables to analytics"}
```

## Code

The input is a folder of JSON events, including one row with a null `user_id`. Read it from the lake, keep three columns, drop incomplete rows and write curated Parquet.

```python
raw = spark.read.json("s3://bucket/raw/events/")
curated = raw.select("event_id", "user_id", "event_type").dropna()
curated.write.mode("overwrite").parquet("s3://bucket/curated/events/")
curated.show(3, truncate=False)
```

| Line | What it does |
| --- | --- |
| 1 | Reads raw JSON events from the lake. |
| 2 | Keeps three useful columns and drops rows with missing values. |
| 3 | Writes the curated table back to the lake as Parquet. |
| 4 | Prints three rows to check the result. |

Expected output:

```output
+--------+-------+----------+
|event_id|user_id|event_type|
+--------+-------+----------+
|e1      |u1     |click     |
|e2      |u2     |view      |
+--------+-------+----------+
```

## Common mistakes

- **Calling a folder of random files a lake**: without cataloging and governance it is just a swamp.
- **Loading raw data straight into dashboards**: users see duplicates and bad types.
- **Ignoring small files**: thousands of tiny files slow every downstream read.
- **No retention policy**: storage grows forever with no owner.

## Practice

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

Lakes hold cheap raw files with schema-on-read; warehouses hold structured tables with schema-on-write and fast SQL. Most companies use both, often with bronze, silver and gold layers, and lakehouse formats bring warehouse features to lake storage.

See also [CSV, JSON, Parquet and ORC](../08-reading-and-writing-data/csv-json-parquet-orc.html) — for the file formats that land in a lake.
