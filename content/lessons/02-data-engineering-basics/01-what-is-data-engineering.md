---
title: What is Data Engineering?
summary: Understand the discipline that moves, cleans and serves data so analysts and models can trust it.
minutes: 12
level: Beginner
tags: [data-engineering, foundations, pipelines]
---

## What is it?

**Data engineering** is the work of building the systems that move data from where it is created to where it can be used. That means collecting, storing, cleaning, transforming and serving data reliably.

## Example

A shop has an order database, a payment provider and a web click stream, each in a different format. The data team builds a pipeline that copies the sources into a data lake, cleans and joins them, and writes a daily sales table for a dashboard and a churn model.

## How it works

- A typical platform has layers: sources produce data, ingestion copies it, storage keeps raw and curated data, transformation cleans and models it, and serving delivers it to dashboards and models.
- Good pipelines are **idempotent** (safe to rerun), **observable** (they report what happened) and **recoverable** (they can resume after failure).
- PySpark is a common transformation engine in the middle: it reads raw files and writes clean tables.

```diagram
{"name": "etl-pipeline", "caption": "Raw data flows through ingestion, storage and transformation before it reaches analysts and models.", "alt": "Stages of a data pipeline from sources to serving"}
```

## Code

The input is `data/orders.csv` with order id, customer id, amount, status and order date. Read it, drop rows missing a key field, and write one revenue row per day.

```python
from pyspark.sql import functions as F

orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
clean = orders.dropna(subset=["order_id", "amount"])
daily = clean.groupBy("order_date").agg(F.sum("amount").alias("revenue"))
daily.write.mode("overwrite").parquet("out/daily_orders")
daily.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark's column functions. |
| 3 | Reads the raw orders file with headers and inferred types. |
| 4 | Drops rows missing a key or an amount. |
| 5 | Groups by day and sums the amount into a `revenue` column. |
| 6 | Writes the result as Parquet, replacing the previous run. |
| 7 | Prints the table so you can check the result. |

Expected output:

```output
+----------+-------+
|order_date|revenue|
+----------+-------+
|2024-01-15|  200.5|
|2024-01-16|   45.0|
+----------+-------+
```

## Common mistakes

- **Skipping the raw layer**: if a transformation is wrong, you need the original data to replay it.
- **Non-idempotent writes**: appending on every rerun duplicates data. Use overwrite or merge.
- **No data quality checks**: a pipeline that runs but produces wrong numbers is worse than one that fails.
- **No alerting**: failures should page someone, not wait in a log file.

## Practice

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

Data engineering builds the reliable path from raw sources to usable data. Good pipelines are layered, idempotent, checked and observable, with PySpark doing the transformation in the middle.

See also [ETL vs ELT](etl-vs-elt.html) — for the main design choice inside a data engineering role.
