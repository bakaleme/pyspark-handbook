---
title: ETL vs ELT
summary: Compare transform-before-load and load-then-transform pipelines, and know when each fits.
minutes: 13
level: Beginner
tags: [data-engineering, etl, elt, pipelines]
---

## What is it?

**ETL** means Extract, Transform, Load: clean the data in a separate engine, then load the result into storage. **ELT** means Extract, Load, Transform: load the raw data first, then transform it where it lives, usually with SQL in a warehouse.

## Example

A marketing team imports CRM contacts. In ETL, a Python job cleans phone numbers and deduplicates before loading; in ELT, the raw export lands in a `raw_contacts` table and an analyst cleans it with SQL into `dim_contacts`.

## How it works

- ETL transforms in Spark or Python before loading only clean data. Raw history is often discarded.
- ELT loads raw data first and transforms it afterward with warehouse or lake compute, keeping raw history.
- Modern lakehouse platforms blur the line because Spark can read raw files, transform them and write curated tables.
- The useful question is where the raw data lands and who transforms it.

```diagram
{"name": "etl-pipeline", "caption": "ETL transforms before loading; ELT loads raw data and transforms it afterward.", "alt": "Pipeline stages comparing ETL and ELT order"}
```

## Code

The input is a JSON file with an `event_id`, `user_id` and text `event_time`, including one duplicate event. Read it, transform it, remove duplicate ids, and load the result as Parquet.

```python
raw = spark.read.json("data/events.json")
parsed = raw.selectExpr("event_id", "user_id", "to_timestamp(event_time) as event_time")
deduped = parsed.dropDuplicates(["event_id"])
deduped.write.mode("overwrite").parquet("out/events")
deduped.orderBy("event_id").show(truncate=False)
```

| Line | What it does |
| --- | --- |
| 1 | Extracts raw JSON events into a DataFrame. |
| 2 | Transforms: selects fields and parses the timestamp text. |
| 3 | Removes duplicate events by id. |
| 4 | Loads the result as Parquet, overwriting the previous run. |
| 5 | Prints the loaded rows in id order for verification. |

Expected output:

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
- **Loading raw data with no schema control**: garbage types spread into every downstream query.
- **Treating ELT as "no transformation"**: someone still owns the cleaning SQL.
- **Duplicating transformations**: ETL and ELT jobs that both clean the same table disagree eventually.

## Practice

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

ETL transforms before loading; ELT loads first and transforms in storage. PySpark can implement either style, so decide by where raw data lands and who owns the transformations.

See also [Building ETL Pipelines](../11-production-data-engineering/building-etl-pipelines.html) — to see pipeline stages built end to end.
