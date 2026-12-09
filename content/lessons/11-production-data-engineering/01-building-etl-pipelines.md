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

An **ETL pipeline** moves data through three stages:

- **Extract**: read from a source.
- **Transform**: clean, join, aggregate, validate.
- **Load**: write to a target.

```python
raw = extract(spark, config)
clean = transform(raw)
load(clean, config)
```

A production pipeline adds config, logging, validation, retries and a schedule.

## Why do we need it?

A one-off script breaks when:

- Paths change between environments.
- A column arrives with a new type.
- A run fails halfway and leaves partial data.
- Nobody knows which step produced a number.

A structured pipeline is testable, repeatable and observable. Each stage has one job and
one place to change.

## A simple real-world example

A shop ingests orders from a database export:

1. **Extract** the raw CSV.
2. **Transform**: drop invalid ids, fill missing amounts, keep known statuses, add a load
   timestamp.
3. **Load** the result as Parquet partitioned by date.

The same function runs locally with temp paths and in production with S3 paths from
config.

## How it works

```diagram
{"name": "etl-pipeline", "caption": "Data flows from a raw source through transformation and validation to a curated target.", "alt": "A pipeline from source through extract, transform and load stages to a target table."}
```

Typical layers:

```text
raw / bronze      source data as received, append-only
staging / silver  cleaned, typed, deduplicated
curated / gold    business aggregates, ready for dashboards
```

Design rules:

- Separate I/O from logic: `extract` and `load` touch the outside world; `transform` is a
  pure DataFrame function.
- Pass a config object, not hardcoded paths.
- Validate before writing: row counts, null keys, accepted values.
- Write idempotently so a retry is safe.
- Log counts and durations per stage.
- **On Databricks:** Prefer Spark Declarative Pipelines (SDP) orchestration and Databricks Lakeflow Jobs for scheduling; store files in Unity Catalog Volumes at `/Volumes/<catalog>/<schema>/<volume>/...`, not legacy `/FileStore/tables/`.

## PySpark syntax

```python
from dataclasses import dataclass

@dataclass
class Config:
    source: str
    target: str

def extract(spark, config):
    return spark.read.csv(config.source, header=True, inferSchema=True)

def transform(df):
    return df.dropna(subset=["order_id"])

def load(df, config):
    df.write.mode("overwrite").parquet(config.target)

def run(spark, config):
    load(transform(extract(spark, config)), config)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 36 | Defines the pipeline entry point with injected config. |
| 37 | Reads the source into a DataFrame. |
| 38 | Applies all cleaning and business rules. |
| 39 | Writes the result to the target. |
| 40 | Returns the clean DataFrame for tests or callers. |

## Sample input

```text
orders.csv
order_id,amount,status
1,100.0,paid
2,,pending
,50.0,paid
3,20.0,cancelled
```

## Expected output

```output
+--------+------+-------+--------------------+
|order_id|amount| status|           loaded_at|
+--------+------+-------+--------------------+
|       1| 100.0|   paid|2026-12-07 20:00:...|
|       2|   0.0|pending|2026-12-07 20:00:...|
+--------+------+-------+--------------------+
```

## Common mistakes

- **One giant script**: impossible to test or reuse.
- **Hardcoded paths**: the same code cannot run in dev and prod.
- **No validation**: bad data reaches dashboards.
- **Non-idempotent writes**: a retry duplicates rows.
- **Mixing I/O and business logic**: tests need real files.
- **No logging**: failures leave no evidence.
- **No orchestration**: nothing retries or alerts.

## Performance tips

- Filter and select as early as possible.
- Cache a DataFrame only if several stages reuse it.
- Write partitioned by the columns consumers filter on.
- Avoid `collect()` in the pipeline; keep everything in DataFrames.
- Keep transform functions pure so Catalyst can optimize the whole chain.

## Interview questions

1. What belongs in extract, transform and load?
2. Why separate I/O from business logic?
3. What makes a pipeline idempotent?
4. Where do validation checks belong?
5. What are bronze, silver and gold layers?

## Practice exercises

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

A good ETL pipeline is small functions with one responsibility each: extract, transform,
load, wrapped by config, validation, logging and an orchestrator. Keep logic pure,
writes idempotent and stages observable.

See also [End-to-end mini pipeline](../../cookbook.html#k-014) — to run a small pipeline from extract to load.
