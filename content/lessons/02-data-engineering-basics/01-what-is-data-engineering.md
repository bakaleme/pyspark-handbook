---
title: What is Data Engineering?
summary: Understand the discipline that moves, cleans and serves data so analysts and models can trust it.
minutes: 12
level: Beginner
tags: [data-engineering, foundations, pipelines]
---

## What is it?

**Data engineering** is the work of building the systems that move data from where it is
created to where it can be used. That means collecting it, storing it, cleaning it,
transforming it and serving it reliably.

```text
source systems → ingestion → storage → transformation → analytics / ML
```

## Why do we need it?

Applications produce raw, messy data in many formats. Analysts need clean tables. Machine
learning models need consistent features. Dashboards need fresh numbers every morning.
Someone has to build and maintain that path, and make it correct, on time and recoverable
when it breaks. That is the data engineer's job.

## A simple real-world example

A shop has an order database, a payment provider and a web click stream. Each speaks a
different format. The data team builds a pipeline that:

1. copies the sources into a data lake,
2. cleans and joins them,
3. writes a daily sales table,
4. powers a dashboard and a churn model.

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
clean = orders.dropna(subset=["order_id", "amount"])
daily = clean.groupBy("order_date").agg(F.sum("amount").alias("revenue"))
daily.write.mode("overwrite").parquet("out/daily_orders")
daily.show()
```

## How it works

A typical data platform has layers:

| Layer | Purpose | Example tools |
| --- | --- | --- |
| Sources | Where data is born | app database, APIs, logs |
| Ingestion | Copy data in | Kafka, Fivetran, custom jobs |
| Storage | Keep raw and curated data | S3, HDFS, warehouse |
| Transformation | Clean, join, model | Spark, dbt, SQL |
| Serving | Deliver to users | dashboards, feature stores |

```diagram
{"name": "etl-pipeline", "caption": "Raw data flows through ingestion, storage and transformation before it reaches analysts and models.", "alt": "Stages of a data pipeline from sources to serving"}
```

Good pipelines are **idempotent** (safe to rerun), **observable** (they report what happened)
and **recoverable** (they can resume after failure).

## PySpark syntax

PySpark is a common transformation engine for the middle of the pipeline:

```python
from pyspark.sql import functions as F

raw = spark.read.json("data/events.json")
curated = (raw.filter(F.col("event_type").isNotNull())
              .withColumn("event_date", F.to_date("event_time")))
curated.write.mode("overwrite").parquet("out/events")
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
clean = orders.dropna(subset=["order_id", "amount"])
daily = clean.groupBy("order_date").agg(F.sum("amount").alias("revenue"))
daily.write.mode("overwrite").parquet("out/daily_orders")
daily.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark's column functions. |
| 2 | Blank line between imports and the pipeline. |
| 3 | Reads the raw orders file with headers and inferred types. |
| 4 | Drops rows missing a key or an amount. |
| 5 | Groups by day and sums the amount into a `revenue` column. |
| 6 | Writes the result as Parquet, replacing the previous run. |
| 7 | Prints the table so you can check the result. |

## Sample input

```text
order_id,customer_id,amount,status,order_date
1,10,120.0,paid,2024-01-15
2,11,80.5,paid,2024-01-15
3,10,,pending,2024-01-16
4,12,45.0,paid,2024-01-16
```

## Expected output

```output
+----------+-------+
|order_date|revenue|
+----------+-------+
|2024-01-15|  200.5|
|2024-01-16|   45.0|
+----------+-------+
```

## Common mistakes

- **Skipping the raw layer**: if a transformation is wrong, you need the original data to
  replay it.
- **Non-idempotent writes**: appending on every rerun duplicates data. Use overwrite or
  merge.
- **No data quality checks**: a pipeline that runs but produces wrong numbers is worse than
  one that fails.
- **Ignoring schema changes**: a new source column can silently break downstream jobs.
- **No alerting**: failures should page someone, not wait in a log file.

## Performance tips

- Store raw data once and derive everything else from it.
- Partition large tables by date so readers scan less.
- Compact small files before the next stage reads them.
- Push filters and column selection as close to the source as possible.
- Measure cost per pipeline; wasted compute is a design smell.

## Interview questions

1. What does a data engineer do that a data analyst does not?
2. What makes a pipeline idempotent, and why does it matter?
3. Why keep a raw layer instead of transforming in place?
4. What is data quality, and where do checks belong?
5. How would you recover a pipeline that failed halfway?

## Practice exercises

```quiz
{
  "question": "Which layer keeps the original, untransformed data so a pipeline can be replayed?",
  "options": ["Serving layer", "Raw layer", "Dashboard", "Feature store"],
  "answer": 1,
  "explanation": "The raw layer stores data exactly as it arrived, so transformations can be rerun after a bug fix."
}
```

```exercise
{
  "title": "Build a small daily pipeline",
  "prompt": "Read the orders CSV, keep only paid orders, and write one row per status with the order count.",
  "starter": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# filter, aggregate and write",
  "solution": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\npaid = orders.filter(orders.status == \"paid\")\ncounts = paid.groupBy(\"status\").count()\ncounts.write.mode(\"overwrite\").parquet(\"out/paid_orders\")\ncounts.show()",
  "explanation": "filter keeps paid rows, groupBy().count() aggregates them, and the write is idempotent because it overwrites."
}
```

## Summary

Data engineering builds the reliable path from raw sources to usable data. Good pipelines
are layered, idempotent, checked and observable. PySpark is the transformation engine in the
middle, reading raw files and writing clean tables for analysts and models.

See also [ETL vs ELT](etl-vs-elt.html) — for the main design choice inside a data engineering role.
