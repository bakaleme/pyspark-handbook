---
title: Data Quality Checks
summary: Assert completeness, uniqueness, validity and freshness before bad data reaches consumers.
minutes: 15
level: Advanced
tags: [spark, production, data-quality, validation, expectations]
---

## What is it?

**Data quality checks** are automated tests on a dataset: completeness (required values are not null), uniqueness (no duplicate keys), validity (values in an allowed set or range), referential integrity, freshness and volume. They run between transform and load and decide whether data is published.

## Example

An orders pipeline checks that `order_id` is never null and is unique, that `amount >= 0`, and that `status` is one of `paid`, `pending` or `cancelled`. If a hard check fails, the job stops before writing the curated table; soft checks such as volume raise a warning and a metric.

## How it works

- Each check returns a count of violating rows; a check passes when the count is within its threshold, usually zero.
- Hard failures stop the pipeline; soft failures log and alert.
- Validate before writing so bad data never reaches consumers.
- Store metrics so quality trends are visible, and quarantine bad rows so they can be fixed and replayed.

## Code

```python
from pyspark.sql import functions as F

df = spark.createDataFrame(
    [(1, 100.0, "paid"), (2, -5.0, "paid"), (2, 20.0, "unknown"), (None, 10.0, "pending")],
    ["order_id", "amount", "status"],
)

def violation_count(frame, condition):
    return frame.filter(condition).count()

checks = [
    ("order_id_not_null", violation_count(df, F.col("order_id").isNull()), 0),
    ("amount_non_negative", violation_count(df, F.col("amount") < 0), 0),
    ("status_allowed", violation_count(df, ~F.col("status").isin("paid", "pending", "cancelled")), 0),
    ("order_id_unique", df.count() - df.select("order_id").distinct().count(), 0),
]

metrics = spark.createDataFrame(checks, ["check", "violations", "threshold"])
metrics.show()

def run_quality_gate(checks):
    failed = [name for name, violations, threshold in checks if violations > threshold]
    if failed:
        raise ValueError(f"quality checks failed: {failed}")

try:
    run_quality_gate(checks)
except ValueError as exc:
    print(exc)
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates four orders with a null id, a negative amount, a duplicate id and an unknown status. |
| 8-9 | Defines a reusable check that counts rows matching a bad-data condition. |
| 11-16 | Runs four checks with a zero threshold for each. |
| 18-19 | Builds and shows the metrics table. |
| 21-24 | Defines the gate that raises when any check is over threshold. |
| 26-29 | Runs the gate and prints the error instead of crashing. |

Expected output:

```output
+------------------+----------+---------+
|             check|violations|threshold|
+------------------+----------+---------+
|   order_id_not_null|        1|        0|
| amount_non_negative|        1|        0|
|     status_allowed|        1|        0|
|     order_id_unique|        1|        0|
+------------------+----------+---------+

ValueError: quality checks failed: ['order_id_not_null', 'amount_non_negative', 'status_allowed', 'order_id_unique']
```

## Common mistakes

- Checking only nulls; uniqueness, ranges and referential integrity matter too.
- Checking after publishing, when consumers have already seen the bad data.
- Collecting rows to the driver to validate; use Spark filters and counts.
- Raising on every soft warning, which makes the pipeline flaky.

## Practice

```quiz
{
  "question": "Which check detects a duplicate business key?",
  "options": ["count(filter(col.isNull()))", "count - countDistinct(key)", "max(amount) > 0", "isFresh(timestamp)"],
  "answer": 1,
  "explanation": "Comparing the row count with the distinct key count exposes duplicates."
}
```

```exercise
{
  "title": "Add a referential integrity check",
  "prompt": "Check that every customer_id in orders exists in customers.",
  "starter": "orphans = orders.join(customers, ...).count()",
  "solution": "orphans = orders.join(customers, \"customer_id\", \"left_anti\").count()\nif orphans:\n    raise ValueError(f\"orphan orders: {orphans}\")",
  "explanation": "A left anti join keeps orders with no matching customer, and the count decides pass or fail."
}
```

## Summary

Data quality checks assert the contract of a dataset: keys, ranges, allowed values, references and volume. Count violations in Spark, compare against thresholds, publish or quarantine, and keep the metrics so quality is visible over time.

See also [Data quality checks with quarantine](../../cookbook.html#k-009) — to quarantine records that fail quality checks.
