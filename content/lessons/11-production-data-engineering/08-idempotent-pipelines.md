---
title: Idempotent Pipelines
summary: Make a retry or rerun produce exactly the same result, never duplicates.
minutes: 15
level: Advanced
tags: [spark, production, idempotency, retries, overwrite, merge]
---

## What is it?

A pipeline is **idempotent** when running it twice on the same input produces the same
output, as if it ran once.

```text
run 1  ──▶ output A
run 2  ──▶ output A   (not A + A)
```

## Why do we need it?

Distributed jobs fail partway. Orchestrators retry. Engineers rerun a backfill after a
bug fix. If a rerun appends duplicates, every retry corrupts the data.

Idempotency is what makes retries safe. It is a property of the write pattern, not of
Spark itself.

## A simple real-world example

An hourly revenue job writes per-city totals. It times out after writing, and the
orchestrator retries.

- With `append`, the second run doubles every total.
- With a partition overwrite keyed by hour, the second run replaces the first. The final
  table is correct.

## How it works

```text
same input + same logic + same run id
                │
                ▼
        deterministic transform
                │
                ▼
   write that replaces, not adds
   (partition overwrite / merge / delete+insert)
                │
                ▼
        commit progress after success
```

Ways to make a write idempotent:

- Overwrite a partition that represents the unit of work (hour, day, key range).
- Upsert with `MERGE` on a business key (table formats).
- Deduplicate by a natural key before appending.
- Use a deterministic run id and delete its previous output first.
- Store progress only after the write commits.

## PySpark syntax

```python
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")

result.write.mode("overwrite").partitionBy("order_date").parquet(path)

# or upsert into a table format that supports MERGE
```

## Commonly used code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
bad_path = os.path.join(tmp, "append")
good_path = os.path.join(tmp, "idempotent")
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")

orders = spark.createDataFrame(
    [("2024-01-15", "US", 100.0), ("2024-01-15", "IN", 50.0), ("2024-01-16", "US", 25.0)],
    ["order_date", "country", "amount"],
)
daily = orders.groupBy("order_date", "country").agg(F.sum("amount").alias("total"))

# non-idempotent: a retry doubles the rows
daily.write.mode("append").parquet(bad_path)
daily.write.mode("append").parquet(bad_path)
print("append twice:", spark.read.parquet(bad_path).count())

# idempotent: a retry replaces the same partitions
daily.write.mode("overwrite").partitionBy("order_date").parquet(good_path)
daily.write.mode("overwrite").partitionBy("order_date").parquet(good_path)
print("overwrite twice:", spark.read.parquet(good_path).count())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 17 | Writes the daily result by appending. |
| 18 | Repeats the same write, duplicating every row. |
| 22 | Writes the result partitioned by date. |
| 23 | Repeats the write; dynamic overwrite (enabled on line 8) replaces the same partitions, so the count is unchanged. |

## Sample input

```text
order_date | country | amount
2024-01-15 | US      | 100.0
2024-01-15 | IN      | 50.0
2024-01-16 | US      | 25.0
```

## Expected output

```output
append twice: 6
overwrite twice: 3
```

## Common mistakes

- **Appending on every run**: retries duplicate data.
- **Non-deterministic dedupe**: `dropDuplicates` can keep a different row each run.
- **Adding `current_timestamp()` to the output**: the same input produces different rows.
- **Saving progress before the write commits**: a failed write is marked done.
- **Partial writes without a transaction**: half the partitions are new, half old.
- **Random partitioning in the output**: file layout changes on every run.

## Performance tips

- Overwrite only the affected partitions.
- Use `MERGE` for large tables where rewriting a partition is too expensive.
- Keep a business key so upserts are possible.
- Make transforms deterministic: explicit ordering and tie-breakers.
- Compact after many small overwrites.

## Interview questions

1. What does idempotent mean for a data pipeline?
2. Why is `append` not idempotent?
3. How does dynamic partition overwrite help?
4. What is the role of a run id?
5. How do you make a streaming sink idempotent?

## Practice exercises

```quiz
{
  "question": "Which write pattern is idempotent for a daily aggregate?",
  "options": ["Append every run", "Overwrite the affected date partitions", "Collect and dedupe in Python", "Write with a random path"],
  "answer": 1,
  "explanation": "Replacing the same partitions with the same content keeps the result unchanged across retries."
}
```

```exercise
{
  "title": "Make an append idempotent",
  "prompt": "Rewrite an append of daily results as a dynamic partition overwrite by order_date.",
  "starter": "daily.write.mode(\"append\").parquet(path)",
  "solution": "spark.conf.set(\"spark.sql.sources.partitionOverwriteMode\", \"dynamic\")\ndaily.write.mode(\"overwrite\").partitionBy(\"order_date\").parquet(path)",
  "explanation": "The overwrite replaces the days present in the result, so a rerun produces the same table."
}
```

## Summary

Idempotency makes retries safe. Use partition overwrite, merge or delete-then-insert,
keep transforms deterministic, and commit progress only after a successful write. An
append on every run is the most common way to break it.

See also [Idempotent processing with dynamic overwrite](../../cookbook.html#k-011) — to make reprocessing safe with dynamic overwrite.
