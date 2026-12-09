---
title: Project 6: Production-Style ETL Project
summary: A configurable pipeline with data-quality checks, quarantine, metrics and failure thresholds.
minutes: 50
level: Project
tags: [project, production, data-quality, etl]
---

## What is it?

A production-shaped ETL job rather than a script:

- configuration in a dataclass, not hardcoded paths
- data-quality rules with reasons
- bad rows quarantined, good rows continue
- a quarantine-rate threshold that fails the run
- structured logging and a metrics dict
- partitioned, idempotent warehouse output

**Requirements**

- Read orders from CSV and customers from JSON.
- Validate every order:
  - `order_id` is not null
  - `amount` is not null and greater than zero
  - `status` is one of `paid`, `pending`, `cancelled`
  - `customer_id` exists in the customer table
- Write invalid rows to a quarantine path with a `reason` column.
- Fail the run when the quarantine rate exceeds a configurable limit.
- Build a daily summary: orders, revenue, distinct customers.
- Write the summary to Parquet partitioned by date.
- Log counts and metrics; return them for tests.

## Why do we need it?

A job that only works on clean data is a demo. Real pipelines receive negative amounts,
unknown keys, null statuses and malformed rows every day. The production question is what
happens then: crash everything, silently drop rows, or quarantine the bad ones and keep
going with a visible metric? This project implements the third option, plus a guard that
stops the run when the input is too broken to trust.

## A simple real-world example

A nightly orders feed has six rows. One has a negative amount from a refund bug. The job
quarantines that row, processes the other five, and reports 16.7% quarantined. If the next
feed were 60% broken, the job would fail loudly instead of writing a half-empty warehouse
table that dashboards would silently trust.

## How it works

1. Read the sources.
2. Join the dimension.
3. Compute a `reason` string per row.
4. Split good and bad.
5. Measure the bad rate and enforce the threshold.
6. Aggregate the good rows.
7. Write the warehouse and the quarantine.
8. Log and return metrics.

```diagram
{"name": "etl-pipeline", "caption": "Extract, validate and split, load the good rows, quarantine the rest, and report metrics.", "alt": "Orders and customers flowing through validation into warehouse and quarantine outputs"}
```

## PySpark syntax

```python
df.join(dim, "customer_id", "left")
F.when(cond, "reason").otherwise(...)
F.concat_ws("; ", reason_a, reason_b)
df.filter(F.col("reason") == "")
df.groupBy("order_date").agg(F.count("*"), F.sum("amount"), F.countDistinct("customer_id"))
df.write.mode("overwrite").partitionBy("order_date").parquet(path)
```

## Commonly used code

```python
import logging
import os
import tempfile
from dataclasses import dataclass

from pyspark.sql import functions as F

logger = logging.getLogger("orders_etl")

ALLOWED_STATUSES = ["paid", "pending", "cancelled"]


@dataclass
class EtlConfig:
    orders_path: str
    customers_path: str
    warehouse_path: str
    quarantine_path: str
    max_quarantine_rate: float = 0.2


def run_etl(spark, config):
    orders = spark.read.csv(config.orders_path, header=True, inferSchema=True)
    customers = spark.read.json(config.customers_path).select("customer_id", "name", "city")

    total = orders.count()
    if total == 0:
        raise ValueError("orders input is empty")

    enriched = orders.join(customers, "customer_id", "left")

    checked = enriched.withColumn(
        "reason",
        F.concat_ws(
            "; ",
            F.when(F.col("order_id").isNull(), "missing order id"),
            F.when(F.col("amount").isNull() | (F.col("amount") <= 0), "amount must be positive"),
            F.when(~F.col("status").isin(ALLOWED_STATUSES), "invalid status"),
            F.when(F.col("customer_id").isNull() | F.col("name").isNull(), "unknown customer"),
        ),
    )

    good = checked.filter(F.col("reason") == "").drop("reason")
    bad = checked.filter(F.col("reason") != "").select(
        "order_id", "customer_id", "amount", "status", "order_date", "reason"
    )

    bad_count = bad.count()
    rate = bad_count / total
    logger.info(
        "validated %d rows: %d good, %d quarantined (%.1f%%)",
        total, total - bad_count, bad_count, rate * 100,
    )

    if rate > config.max_quarantine_rate:
        bad.write.mode("overwrite").parquet(config.quarantine_path)
        raise ValueError(
            f"quarantine rate {rate:.1%} exceeds {config.max_quarantine_rate:.1%}"
        )

    daily = (
        good.groupBy("order_date")
        .agg(
            F.count("*").alias("orders"),
            F.round(F.sum("amount"), 2).alias("revenue"),
            F.countDistinct("customer_id").alias("customers"),
        )
        .orderBy("order_date")
    )

    daily.write.mode("overwrite").partitionBy("order_date").parquet(config.warehouse_path)
    bad.write.mode("overwrite").parquet(config.quarantine_path)

    metrics = {
        "read": total,
        "good": total - bad_count,
        "quarantined": bad_count,
        "revenue": good.agg(F.round(F.sum("amount"), 2)).first()[0],
    }
    logger.info("metrics: %s", metrics)
    return daily, bad, metrics


logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")

with tempfile.TemporaryDirectory() as tmp:
    orders_path = os.path.join(tmp, "orders.csv")
    customers_path = os.path.join(tmp, "customers.json")
    warehouse_path = os.path.join(tmp, "warehouse")
    quarantine_path = os.path.join(tmp, "quarantine")

    with open(orders_path, "w") as handle:
        handle.write(
            "order_id,customer_id,amount,status,order_date\n"
            "1,C-1,120.5,paid,2024-01-05\n"
            "2,C-2,80.0,pending,2024-01-05\n"
            "3,C-1,-10.0,paid,2024-01-05\n"
            "4,C-2,45.0,paid,2024-01-06\n"
            "5,C-3,30.0,cancelled,2024-01-06\n"
            "6,C-1,25.0,paid,2024-01-06\n"
        )
    with open(customers_path, "w") as handle:
        handle.write(
            '{"customer_id": "C-1", "name": "Ada", "city": "Paris"}\n'
            '{"customer_id": "C-2", "name": "Grace", "city": "London"}\n'
            '{"customer_id": "C-3", "name": "Alan", "city": "Rome"}\n'
        )

    config = EtlConfig(orders_path, customers_path, warehouse_path, quarantine_path)
    daily, bad, metrics = run_etl(spark, config)
    daily.show()
    bad.show(truncate=False)
    print("metrics:", metrics)
    print("warehouse rows:", spark.read.parquet(warehouse_path).count())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–8 | Imports logging, paths, dataclasses and Spark functions; creates a logger. |
| 10 | The allowed status values, in one place. |
| 13–19 | Configuration object with paths and the failure threshold. |
| 22 | The whole pipeline as a testable function. |
| 23–24 | Reads orders and customers; only needed customer columns. |
| 26–28 | Counts input and rejects an empty feed. |
| 30 | Left join keeps every order even when the customer is unknown. |
| 32–41 | Adds one `reason` column built from all failed rules. |
| 36–39 | Each `when` appends a message only when its rule fails. |
| 43–46 | Splits valid and invalid rows; the bad ones keep the reason. |
| 48–53 | Measures the quarantine rate and logs it. |
| 55–59 | Enforces the threshold: writes quarantine, then fails the run. |
| 61–69 | Daily summary: order count, revenue, distinct customers. |
| 71–72 | Writes partitioned warehouse data and the quarantine table. |
| 74–81 | Builds metrics, logs them, returns the outputs. |
| 84 | Configures logging for the demo. |
| 86–90 | Temporary directory and four paths. |
| 92–101 | Writes the orders CSV with one bad row. |
| 102–107 | Writes the customers JSON. |
| 109–114 | Runs the pipeline, shows results, prints metrics and a read-back count. |

## Sample input

```text
orders.csv
order_id,customer_id,amount,status,order_date
1,C-1,120.5,paid,2024-01-05
2,C-2,80.0,pending,2024-01-05
3,C-1,-10.0,paid,2024-01-05
4,C-2,45.0,paid,2024-01-06
5,C-3,30.0,cancelled,2024-01-06
6,C-1,25.0,paid,2024-01-06

customers.json
{"customer_id": "C-1", "name": "Ada", "city": "Paris"}
{"customer_id": "C-2", "name": "Grace", "city": "London"}
{"customer_id": "C-3", "name": "Alan", "city": "Rome"}
```

## Expected output

```output
INFO orders_etl: validated 6 rows: 5 good, 1 quarantined (16.7%)
INFO orders_etl: metrics: {'read': 6, 'good': 5, 'quarantined': 1, 'revenue': 300.5}
+----------+------+-------+---------+
|order_date|orders|revenue|customers|
+----------+------+-------+---------+
|2024-01-05|     2|  200.5|        2|
|2024-01-06|     3|  100.0|        3|
+----------+------+-------+---------+
+--------+-----------+------+------+----------+-----------------------+
|order_id|customer_id|amount|status|order_date|reason                 |
+--------+-----------+------+------+----------+-----------------------+
|3       |C-1        |-10.0 |paid  |2024-01-05|amount must be positive|
+--------+-----------+------+------+----------+-----------------------+
metrics: {'read': 6, 'good': 5, 'quarantined': 1, 'revenue': 300.5}
warehouse rows: 2
```

## Common mistakes

- **Silently dropping bad rows.** No one notices until a dashboard is wrong. Quarantine and count.
- **Failing on the first bad row.** One malformed order should not stop the whole batch unless the rate is unacceptable.
- **Non-idempotent writes.** Use overwrite or a merge keyed by the run.
- **Raising after writing half the output.** Decide the order: validate, then write.
- **No metrics or logs.** You cannot alert on what you do not measure.
- **Using `inferSchema` for production inputs.** Declare the schema.
- **Hardcoded paths.** Configuration belongs in the config object or environment.
- **Logging PII.** Never log full customer rows.
- **Testing only the happy path.** The failure branch needs a test too.

## Performance tips

- Validate in a single pass: one `withColumn` chain, not one job per rule.
- Avoid calling `count()` repeatedly; reuse cached small results if needed.
- Broadcast the customer dimension when it is small.
- Filter and select before aggregations.
- Keep partitions around 128 MB and avoid a single output file.
- Partition the warehouse by a column used in filters.
- Write quarantine data only when it exists or matters; it is usually small.

## Interview questions

**1. What makes a pipeline "production-ready"?**

Idempotency, configuration, data-quality checks, metrics and logs, a clear failure policy, tests for success and failure, and a documented recovery path. Code that runs is only the start.

**2. Quarantine vs fail-fast?**

Quarantine when individual bad rows are expected and can be isolated; fail when the batch is untrustworthy as a whole. The threshold combines both: quarantine up to a limit, fail beyond it.

**3. How do you make the run idempotent?**

Overwrite the affected partitions or merge on a key, and derive output only from the input. A retry must not double the data.

**4. What metrics would you emit?**

Rows read, good, quarantined, quarantine rate, revenue, distinct customers, duration, and the output partition count. Alert on the rate and on row-count anomalies.

**5. How do you handle schema evolution?**

Declare a schema, allow expected new columns, quarantine rows that do not fit, and version the contract. Silent inference hides breakage.

**6. Where should validation live?**

In the pipeline at the boundary, close to ingestion, so every downstream table receives trusted data. Some teams also add warehouse-level tests as a second net.

**7. How do you recover after a failure?**

The run should be retryable. Check the quarantine output and logs, fix the source or the rule, and rerun the same date; idempotent writes make the retry safe.

**8. Why return metrics instead of only logging them?**

Tests can assert them, and an orchestrator can push them to a monitoring system. Logging is for humans; metrics are for automation.

## Practice exercises

```quiz
{
  "question": "The same nightly batch is accidentally run twice. What keeps the curated table correct after the second run?",
  "options": ["Appending every row again", "Overwriting the partition with the same deduplicated result", "Increasing the shuffle partitions", "Calling collect() before writing"],
  "answer": 1,
  "explanation": "Deterministic deduplication plus an overwrite write makes the second run produce exactly the same table, which is what idempotency means."
}
```

```exercise
{
  "title": "Add a rejected-rows output",
  "prompt": "Write the rejected rows to data/quarantine/orders as Parquet so they can be inspected later.",
  "starter": "clean, errors = validate(raw)\n# write errors to quarantine here",
  "solution": "clean, errors = validate(raw)\nerrors.write.mode('overwrite').parquet('data/quarantine/orders')",
  "explanation": "Quarantining bad rows keeps the main table clean without losing the evidence needed to fix the source."
}
```


```python
import pytest
from pyspark.sql import SparkSession

from production_etl import EtlConfig, run_etl


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-production-etl")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def make_config(tmp_path, orders_text, max_quarantine_rate=0.2):
    orders = tmp_path / "orders.csv"
    customers = tmp_path / "customers.json"
    orders.write_text(orders_text)
    customers.write_text(
        '{"customer_id": "C-1", "name": "Ada", "city": "Paris"}\n'
        '{"customer_id": "C-2", "name": "Grace", "city": "London"}\n'
    )
    return EtlConfig(
        str(orders), str(customers), str(tmp_path / "wh"), str(tmp_path / "q"),
        max_quarantine_rate=max_quarantine_rate,
    )


def test_etl_quarantines_and_aggregates(spark, tmp_path):
    config = make_config(
        tmp_path,
        "order_id,customer_id,amount,status,order_date\n"
        "1,C-1,120.5,paid,2024-01-05\n"
        "2,C-2,80.0,pending,2024-01-05\n"
        "3,C-1,-10.0,paid,2024-01-05\n",
        max_quarantine_rate=0.5,
    )
    daily, bad, metrics = run_etl(spark, config)

    assert metrics == {"read": 3, "good": 2, "quarantined": 1, "revenue": 200.5}
    assert bad.first()["reason"] == "amount must be positive"
    assert daily.count() == 1


def test_etl_fails_when_quarantine_rate_is_too_high(spark, tmp_path):
    config = make_config(
        tmp_path,
        "order_id,customer_id,amount,status,order_date\n"
        "1,C-1,-5.0,paid,2024-01-05\n"
        "2,C-1,-1.0,paid,2024-01-05\n",
    )
    with pytest.raises(ValueError, match="quarantine rate"):
        run_etl(spark, config)
```

Run with `pytest -q`. Then add a rule for duplicate `order_id` and a test for an unknown customer.

## Summary

A production ETL job is a contract: typed input, explicit rules, visible failures, idempotent output and measurable results. The quarantine pattern keeps one bad row from stopping the batch while the threshold stops a bad batch from poisoning the warehouse. This project is the template you can extend with scheduling, alerts and real storage.

See also [End-to-end mini pipeline](../../cookbook.html#k-014) — to run a complete miniature pipeline.
