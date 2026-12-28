---
title: Building ETL Pipelines
summary: Structure a pipeline as extract, transform and load functions with config, validation and a clear entry point.
minutes: 16
level: Advanced
tags: [spark, production, etl, pipelines, architecture]
video: etl-pipeline
videoCaption: "Raw data arrives from many places"
chapters:
  - { time: 0, label: "Raw data arrives from many places" }
  - { time: 5, label: "Extract" }
  - { time: 12, label: "Transform" }
  - { time: 19, label: "Join them with the customer table" }
  - { time: 26, label: "Aggregate to the shape the business needs" }
  - { time: 33, label: "Load" }
  - { time: 41, label: "Extract, transform, load" }
---

## What is it?

An **ETL pipeline** moves data through three stages: **extract** (read from a source), **transform** (clean, join, aggregate, validate) and **load** (write to a target). A production pipeline wraps those stages with config, validation, logging and scheduling so a rerun is safe.

## Example

A shop exports one `orders.csv` each night. The job reads it, drops rows with no order id, fills missing amounts with zero, keeps paid and pending orders, adds a load timestamp, and overwrites Parquet partitioned by date.

## How it works

```diagram
{"name": "etl-pipeline", "caption": "Data flows from a raw source through transformation and validation to a curated target.", "alt": "A pipeline from source through extract, transform and load stages to a target table."}
```

- Separate I/O from logic: `extract` and `load` touch the outside world; `transform` is a pure DataFrame function.
- Pass a config object instead of hardcoded paths.
- Validate before writing: row counts, null keys, allowed values.
- Write idempotently (`overwrite` or `MERGE`) so a retry is safe.
- Log counts and durations per stage.

Typical layers are raw/bronze (source data as received), staging/silver (cleaned and deduplicated) and curated/gold (business aggregates). On Databricks, prefer Spark Declarative Pipelines and Unity Catalog Volumes at `/Volumes/...` instead of legacy `/FileStore` paths.

## Code

```python
import os
import tempfile
from dataclasses import dataclass
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
source = os.path.join(tmp, "orders.csv")
target = os.path.join(tmp, "orders_clean")

with open(source, "w") as f:
    f.write("order_id,amount,status\n")
    f.write("1,100.0,paid\n")
    f.write("2,,pending\n")
    f.write(",50.0,paid\n")
    f.write("3,20.0,cancelled\n")

@dataclass
class Config:
    source: str
    target: str

def extract(spark, config):
    return spark.read.csv(config.source, header=True, inferSchema=True)

def transform(df):
    return (
        df.dropna(subset=["order_id"])
          .withColumn("amount", F.coalesce("amount", F.lit(0.0)))
          .filter(F.col("status").isin("paid", "pending"))
          .withColumn("loaded_at", F.current_timestamp())
    )

def load(df, config):
    df.write.mode("overwrite").parquet(config.target)

def run(spark, config):
    raw = extract(spark, config)
    clean = transform(raw)
    load(clean, config)
    return clean

result = run(spark, Config(source=source, target=target))
result.show()
```

| Line | What it does |
| --- | --- |
| 1-4 | Imports file helpers, the dataclass decorator and Spark functions. |
| 6-8 | Creates temporary paths for the source CSV and target output. |
| 10-15 | Writes the raw orders CSV. |
| 17-20 | Defines a config dataclass for the source and target paths. |
| 22-23 | `extract` reads the CSV with a header and inferred schema. |
| 25-31 | `transform` drops null ids, fills missing amounts, keeps paid and pending statuses and adds a load timestamp. |
| 33-34 | `load` overwrites Parquet at the target path. |
| 36-40 | `run` chains extract, transform and load and returns the clean DataFrame. |
| 42-43 | Runs the pipeline and shows the result. |

Expected output:

```output
+--------+------+-------+--------------------+
|order_id|amount| status|           loaded_at|
+--------+------+-------+--------------------+
|       1| 100.0|   paid|2026-12-07 20:00:...|
|       2|   0.0|pending|2026-12-07 20:00:...|
+--------+------+-------+--------------------+
```

## Common mistakes

- Putting all logic in one script, so nothing can be tested or reused.
- Hardcoding paths instead of reading them from config.
- Skipping validation, so bad data reaches dashboards.
- Appending on every run, so a retry duplicates rows.

## Practice

```quiz
{
  "question": "Which function should contain the cleaning rules?",
  "options": ["extract", "transform", "load", "main"],
  "answer": 1,
  "explanation": "transform is the pure DataFrame-to-DataFrame step, so all cleaning and business rules live there."
}
```

```exercise
{
  "title": "Add a validation gate",
  "prompt": "Before load, raise an error if the transformed DataFrame has any null order_id.",
  "starter": "def run(spark, config):\n    ...",
  "solution": "def run(spark, config):\n    raw = extract(spark, config)\n    clean = transform(raw)\n    if clean.filter(F.col(\"order_id\").isNull()).count() > 0:\n        raise ValueError(\"null order_id after transform\")\n    load(clean, config)\n    return clean",
  "explanation": "The gate checks the contract after transformation and before writing anything."
}
```

## Summary

A good ETL pipeline is small functions with one responsibility each, wrapped by config, validation, logging and an orchestrator. Keep logic pure, writes idempotent and stages observable.

See also [End-to-end mini pipeline](../../cookbook.html#k-014) — to run a small pipeline from extract to load.
