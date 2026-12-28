---
title: Idempotent Pipelines
summary: Make a retry or rerun produce exactly the same result, never duplicates.
minutes: 15
level: Advanced
tags: [spark, production, idempotency, retries, overwrite, merge]
---

## What is it?

A pipeline is **idempotent** when running it twice on the same input produces the same output as running it once. Idempotency is a property of the write pattern, not of Spark itself.

## Example

An hourly revenue job writes per-city totals and times out after writing, so the orchestrator retries. With `append`, the second run doubles every total; with a partition overwrite keyed by hour, the second run replaces the first and the final table is correct.

## How it works

- Overwrite the partition that represents the unit of work (hour, day, key range).
- Upsert with `MERGE` on a business key when using a table format.
- Deduplicate by a natural key before appending, or delete a deterministic run id's previous output first.
- Store progress only after the write commits.
- Keep transforms deterministic: explicit ordering and tie-breakers.

## Code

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

| Line | What it does |
| --- | --- |
| 1-3 | Imports path helpers and Spark functions. |
| 5-8 | Creates temp paths and enables dynamic partition overwrite. |
| 10-14 | Creates three orders and aggregates daily totals per country. |
| 17-19 | Appends the result twice and prints the doubled row count. |
| 22-24 | Overwrites the same date partitions twice and prints the unchanged count. |

Expected output:

```output
append twice: 6
overwrite twice: 3
```

## Common mistakes

- Appending on every run, so retries duplicate data.
- Adding `current_timestamp()` to the output, so the same input produces different rows.
- Using non-deterministic dedupe that can pick a different row each run.
- Saving progress before the write commits, so a failed write is marked done.

## Practice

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

Idempotency makes retries safe. Use partition overwrite, merge or delete-then-insert, keep transforms deterministic, and commit progress only after a successful write. An append on every run is the most common way to break it.

See also [Idempotent processing with dynamic overwrite](../../cookbook.html#k-011) — to make reprocessing safe with dynamic overwrite.
