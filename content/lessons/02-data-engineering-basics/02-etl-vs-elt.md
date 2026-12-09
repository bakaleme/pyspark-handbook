---
title: ETL vs ELT
summary: Compare transform-before-load and load-then-transform pipelines, and know when each fits.
minutes: 13
level: Beginner
tags: [data-engineering, etl, elt, pipelines]
---

## What is it?

**ETL** means Extract, Transform, Load: clean the data in a separate engine, then load the
result into storage.

**ELT** means Extract, Load, Transform: load the raw data first, then transform it where it
lives, usually with SQL in a warehouse.

```text
ETL: source → transform engine → warehouse
ELT: source → warehouse / lake → transform there
```

## Why do we need it?

Both patterns move data from sources to usable tables, but they place the transformation
differently. That choice affects cost, how much raw history you keep, who can debug a bad
number, and how fast you can add a new report. Knowing the trade-off helps you design a
pipeline instead of copying a habit.

## A simple real-world example

A marketing team imports CRM contacts:

- **ETL**: a Python job cleans phone numbers and deduplicates before inserting into the
  warehouse. Only clean rows arrive.
- **ELT**: the raw export lands in a `raw_contacts` table. An analyst writes SQL to clean it
  into `dim_contacts`, and can always look back at what arrived.

## How it works

| Step | ETL | ELT |
| --- | --- | --- |
| Extract | from source | from source |
| Transform | before load, in Spark or Python | after load, in SQL/Spark |
| Load | clean data only | raw data first |
| Raw history | often discarded | kept |
| Typical compute | dedicated engine | warehouse or lake engine |

```diagram
{"name": "etl-pipeline", "caption": "ETL transforms before loading; ELT loads raw data and transforms it afterward.", "alt": "Pipeline stages comparing ETL and ELT order"}
```

Modern lakehouse platforms blur the line: Spark can read raw files, transform them, and
write curated tables, which looks like ETL. The same Spark job can also read a raw table
already loaded by another tool, which looks like ELT. The useful question is **where does
the raw data land, and who transforms it?**

## PySpark syntax

ETL style, transform then write only the result:

```python
clean = spark.read.csv("data/orders.csv", header=True).dropna()
clean.write.mode("overwrite").parquet("out/orders_clean")
```

ELT style, land raw first and transform later:

```python
raw = spark.read.csv("data/orders.csv", header=True)
raw.write.mode("append").parquet("lake/raw/orders")
```

## Commonly used code

```python
raw = spark.read.json("data/events.json")
parsed = raw.selectExpr("event_id", "user_id", "to_timestamp(event_time) as event_time")
deduped = parsed.dropDuplicates(["event_id"])
deduped.write.mode("overwrite").parquet("out/events")
deduped.orderBy("event_id").show(truncate=False)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Extracts raw JSON events into a DataFrame. |
| 2 | Transforms: selects fields and parses the timestamp text. |
| 3 | Removes duplicate events by id. |
| 4 | Loads the result as Parquet, overwriting the previous run. |
| 5 | Prints the loaded rows in id order for verification. |

## Sample input

```text
{"event_id": "e1", "user_id": "u1", "event_time": "2024-01-15 10:30:00"}
{"event_id": "e1", "user_id": "u1", "event_time": "2024-01-15 10:30:00"}
{"event_id": "e2", "user_id": "u2", "event_time": "2024-01-15 11:00:00"}
```

## Expected output

```output
+--------+-------+-------------------+
|event_id|user_id|event_time         |
+--------+-------+-------------------+
|e1      |u1     |2024-01-15 10:30:00|
|e2      |u2     |2024-01-15 11:00:00|
+--------+-------+-------------------+
```

## Common mistakes

- **Transforming without keeping raw data**: you cannot replay or audit a bad load.
- **Loading raw data with no schema control**: garbage types spread into every downstream
  query.
- **Treating ELT as "no transformation"**: someone still owns the cleaning SQL.
- **Duplicating transformations**: ETL and ELT jobs that both clean the same table
  disagree eventually.
- **Ignoring cost**: warehouse compute can be expensive for huge transformations.

## Performance tips

- Keep raw data immutable and cheap; transform into new tables.
- Use the engine that fits the job: Spark for large files and complex processing, SQL for
  convenient warehouse models.
- Partition curated tables by date to keep queries cheap.
- Avoid re-reading raw data for every dashboard; materialize intermediate tables.
- Measure storage versus compute cost before choosing a pattern.

## Interview questions

1. What is the main difference between ETL and ELT?
2. Why have cloud warehouses made ELT more popular?
3. When would you still choose ETL?
4. Where does PySpark fit in each pattern?
5. What are the risks of transforming before loading?

## Practice exercises

```quiz
{
  "question": "In an ELT pipeline, when does transformation happen?",
  "options": ["Before extraction", "After the raw data is loaded", "Only in the source system", "Never"],
  "answer": 1,
  "explanation": "ELT loads raw data first and transforms it afterward, usually inside the warehouse or lake."
}
```

```exercise
{
  "title": "Land raw then curate",
  "prompt": "Read the orders CSV, write it raw to Parquet, then read it back, keep paid orders and count them by status.",
  "starter": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# write raw, then curate",
  "solution": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\norders.write.mode(\"overwrite\").parquet(\"lake/raw/orders\")\nraw = spark.read.parquet(\"lake/raw/orders\")\npaid = raw.filter(raw.status == \"paid\")\npaid.groupBy(\"status\").count().show()",
  "explanation": "The raw write happens before any cleaning, then the curated query reads it back. This is the ELT order of operations."
}
```

## Summary

ETL transforms before loading; ELT loads first and transforms in storage. ETL gives clean
warehouse tables and less raw history. ELT keeps everything replayable and uses warehouse
power. PySpark can implement either style; decide by where raw data lands and who owns the
transformations.

See also [Building ETL Pipelines](../11-production-data-engineering/building-etl-pipelines.html) — to see pipeline stages built end to end.
