---
title: Deduplication
summary: Remove repeated records deterministically, and know which duplicate survives.
minutes: 15
level: Advanced
tags: [spark, production, deduplication, window-functions, data-quality]
---

## What is it?

**Deduplication** removes repeated records from a dataset. There are three common kinds: exact duplicates with `distinct()`, duplicates by key with `dropDuplicates(...)`, and keeping the latest version of a key with a window.

## Example

A payments table has three rows for transaction `T-100`: pending, failed and captured, each with a different `updated_at`. A plain `dropDuplicates(["txn_id"])` keeps an arbitrary one, maybe the failed row; a window ordered by `updated_at` descending keeps the captured row deterministically.

## How it works

```diagram
{"name": "shuffle", "caption": "Deduplication by key shuffles rows so all copies of a key meet in one partition, where a window can rank them.", "alt": "Rows shuffled by key into partitions where duplicates are ranked and removed."}
```

- `distinct()` compares every column. Add a timestamp and nothing is a duplicate.
- `dropDuplicates(cols)` keeps one arbitrary row per key combination.
- `row_number()` over a window ranks rows per key; keep rank 1.
- A window dedupe shuffles rows by key so all copies meet in one partition.
- Streaming dedupe needs a watermark to bound state.

## Code

```python
from pyspark.sql import functions as F
from pyspark.sql.window import Window

df = spark.createDataFrame(
    [
        ("T-100", "pending", "2024-01-15 10:00:00"),
        ("T-100", "failed", "2024-01-15 10:05:00"),
        ("T-100", "captured", "2024-01-15 10:10:00"),
        ("T-101", "captured", "2024-01-15 11:00:00"),
    ],
    ["txn_id", "status", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))

print("rows:", df.count())
print("exact duplicates removed:", df.distinct().count())
print("one row per key:", df.dropDuplicates(["txn_id"]).count())

w = Window.partitionBy("txn_id").orderBy(F.col("updated_at").desc())
latest = df.withColumn("rn", F.row_number().over(w)).filter("rn == 1").drop("rn")
latest.show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports functions and `Window`. |
| 4-12 | Creates four payment rows and parses the timestamp. |
| 14-16 | Prints the row count, exact-duplicate count and one-row-per-key count. |
| 18 | Groups rows by transaction and orders newest first. |
| 19 | Numbers rows per group, keeps rank 1 and drops the helper column. |
| 20 | Shows the latest row per transaction. |

Expected output:

```output
rows: 4
exact duplicates removed: 4
one row per key: 2

+------+--------+-------------------+
|txn_id|  status|         updated_at|
+------+--------+-------------------+
| T-100|captured|2024-01-15 10:10:00|
| T-101|captured|2024-01-15 11:00:00|
+------+--------+-------------------+
```

## Common mistakes

- Assuming which row `dropDuplicates` keeps; it is arbitrary.
- Adding a timestamp before `distinct()`, so no two rows match.
- Having no tie-breaker in the window order, so equal timestamps still pick an arbitrary winner.
- Deduplicating streaming data without a watermark, which grows state without bound.

## Practice

```quiz
{
  "question": "Which approach keeps the newest row per order_id deterministically?",
  "options": ["distinct()", "dropDuplicates(['order_id'])", "row_number() over a window ordered by updated_at desc, filter 1", "collect and use a Python set"],
  "answer": 2,
  "explanation": "The window ranks rows per key with an explicit order, so rank 1 is the newest."
}
```

```exercise
{
  "title": "Keep the latest event",
  "prompt": "Deduplicate events by event_id, keeping the row with the largest event_time.",
  "starter": "w = Window.partitionBy(...).orderBy(...)\nlatest = events...",
  "solution": "w = Window.partitionBy(\"event_id\").orderBy(F.col(\"event_time\").desc())\nlatest = events.withColumn(\"rn\", F.row_number().over(w)).filter(\"rn == 1\").drop(\"rn\")\nlatest.show()",
  "explanation": "The window numbers each event's rows newest first, and filtering rn = 1 keeps exactly one."
}
```

## Summary

`distinct` removes exact copies, `dropDuplicates` keeps an arbitrary row per key, and a window keeps a deterministic one. Deduplicate early, choose the survivor explicitly, and bound streaming state with a watermark.

See also [Deduplicate raw events](../../cookbook.html#k-003) — to deduplicate raw events before loading.
