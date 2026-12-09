---
title: Data Quality Checks
summary: Assert completeness, uniqueness, validity and freshness before bad data reaches consumers.
minutes: 15
level: Advanced
tags: [spark, production, data-quality, validation, expectations]
---

## What is it?

**Data quality checks** are automated tests on a dataset:

- **Completeness**: required columns are not null.
- **Uniqueness**: the key has no duplicates.
- **Validity**: values are in an allowed set or range.
- **Referential integrity**: foreign keys exist in the parent table.
- **Freshness**: the newest record is recent enough.
- **Volume**: the row count is within an expected band.

They run between transform and load, and decide whether data is published.

## Why do we need it?

Bad data is more expensive downstream. A null key breaks a join. A negative amount
corrupts revenue. A missing day makes a dashboard lie.

Checks turn silent corruption into a loud, early failure or a quarantined batch.

## A simple real-world example

An orders pipeline checks:

- `order_id` is never null.
- `order_id` is unique.
- `amount >= 0`.
- `status` is one of `paid`, `pending`, `cancelled`.
- Today's row count is at least half of yesterday's.

If any hard check fails, the job stops before writing the curated table. Soft checks
(such as volume) raise a warning and a metric.

## How it works

```text
transformed data
      │
      ▼
 run checks ──▶ metrics table (name, violations, threshold)
      │
      ├── all pass ──▶ publish
      │
      └── hard fail ──▶ quarantine + raise
```

- Each check returns a count of violating rows.
- A check passes when the count is within its threshold (usually zero).
- Hard failures stop the pipeline. Soft failures log and alert.
- Store the metrics so trends are visible.
- Quarantine the bad rows so they can be fixed and replayed.

## PySpark syntax

```python
def count_violations(df, condition):
    return df.filter(condition).count()

null_ids = count_violations(df, F.col("order_id").isNull())
negative = count_violations(df, F.col("amount") < 0)

if null_ids or negative:
    raise ValueError("quality gate failed")
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 8–9 | Defines a reusable check that counts rows matching a bad-data condition. |
| 13 | Adds the `amount_non_negative` check to the list on lines 11–16, with a zero threshold. |
| 21 | Defines the gate that inspects every check result. |
| 22 | Collects the names of checks over threshold. |
| 23–24 | Stops the pipeline when any hard check fails. |

## Sample input

```text
order_id | amount | status
1        | 100.0  | paid
2        | -5.0   | paid
2        | 20.0   | unknown
null     | 10.0   | pending
```

## Expected output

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

- **Only checking nulls**: uniqueness, ranges and referential integrity matter too.
- **No thresholds**: a 0.01% bad rate may be acceptable; 40% is not.
- **Checking after publishing**: consumers already saw the bad data.
- **Collecting rows to the driver to validate**: use Spark filters and counts.
- **Raising on every soft warning**: the pipeline becomes flaky.
- **Not storing metrics**: you cannot see quality trends.
- **Testing on a sample only**: rare keys hide in the tail.

## Performance tips

- Cache the validated DataFrame if several checks scan it.
- Combine independent conditions into one aggregation when possible.
- Run checks before expensive writes.
- Keep hard checks cheap and exact; sample expensive ones.
- Store metrics in a small table for dashboards and alerts.

## Interview questions

1. Which dimensions of data quality would you check?
2. Hard versus soft checks?
3. How do you implement a uniqueness check in Spark?
4. Where in the pipeline should checks run?
5. How do you handle rows that fail a check?

## Practice exercises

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

Data quality checks assert the contract of a dataset: keys, ranges, allowed values,
references and volume. Count violations in Spark, compare against thresholds, publish or
quarantine, and keep the metrics so quality is visible over time.

See also [Data quality checks with quarantine](../../cookbook.html#k-009) — to quarantine records that fail quality checks.
