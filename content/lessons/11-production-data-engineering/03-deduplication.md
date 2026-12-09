---
title: Deduplication
summary: Remove repeated records deterministically, and know which duplicate survives.
minutes: 15
level: Advanced
tags: [spark, production, deduplication, window-functions, data-quality]
---

## What is it?

**Deduplication** removes repeated records from a dataset.

```python
df.distinct()
df.dropDuplicates(["order_id"])
df.dropDuplicatesWithinWatermark(["event_id"])
```

There are different kinds: exact duplicates, duplicates by key, and "keep the latest
version of a key".

## Why do we need it?

Duplicates creep in everywhere:

- A source system retries a write.
- A join fans out rows.
- A stream reprocesses a batch after a restart.
- A file is ingested twice.

Left alone, duplicates inflate counts, sums and dashboards, and break joins that expect
one row per key.

## A simple real-world example

A payments table has three rows for transaction `T-100`: one pending, one failed, one
captured, each with a different `updated_at`. A plain `dropDuplicates(["txn_id"])` keeps
an arbitrary one, maybe the failed row.

A window that orders by `updated_at` descending keeps the captured row, deterministically.

## How it works

```diagram
{"name": "shuffle", "caption": "Deduplication by key shuffles rows so all copies of a key meet in one partition, where a window can rank them.", "alt": "Rows shuffled by key into partitions where duplicates are ranked and removed."}
```

- `distinct()` compares every column. Add a timestamp and nothing is a duplicate.
- `dropDuplicates(cols)` keeps one arbitrary row per key combination.
- `row_number()` over a window ranks rows per key; keep rank 1.
- `groupBy` with an aggregate can merge duplicates (for example sum amounts).
- Streaming dedupe needs a watermark to bound state.

## PySpark syntax

```python
df.distinct()
df.dropDuplicates()
df.dropDuplicates(["order_id"])

from pyspark.sql.window import Window

w = Window.partitionBy("order_id").orderBy(F.col("updated_at").desc())
latest = df.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 18 | Groups rows by transaction and orders newest first. |
| 19 | Numbers rows 1, 2, 3 inside each group (`row_number`), keeps rank 1 (the newest row), and removes the helper `rn` column. |

## Sample input

```text
txn_id | status   | updated_at
T-100  | pending  | 2024-01-15 10:00:00
T-100  | failed   | 2024-01-15 10:05:00
T-100  | captured | 2024-01-15 10:10:00
T-101  | captured | 2024-01-15 11:00:00
```

## Expected output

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

- **Assuming which row `dropDuplicates` keeps**: it is arbitrary.
- **Adding a timestamp before `distinct`**: no two rows match anymore.
- **Deduplicating after a fan-out join**: fix the join key or aggregate first.
- **Null keys**: all nulls are one key. Decide how to handle them.
- **No tie-breaker in the window**: equal timestamps still produce an arbitrary winner.
- **Streaming dedupe without a watermark**: unbounded state.
- **Deduplicating everything instead of the key**: expensive and may drop valid rows.

## Performance tips

- Deduplicate as early as possible.
- Use `dropDuplicates(["key"])` when any row is fine; it is cheaper than a window.
- A window dedupe needs a shuffle by key; keep the key cardinality reasonable.
- Add a deterministic tie-breaker (id) to the window order.
- In streams, use `dropDuplicatesWithinWatermark`.

## Interview questions

1. Difference between `distinct` and `dropDuplicates`?
2. Which duplicate does `dropDuplicates` keep?
3. How do you keep the latest row per key deterministically?
4. Why does a window dedupe shuffle data?
5. How does streaming dedupe bound its state?

## Practice exercises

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

Deduplication is not one operation. `distinct` removes exact copies, `dropDuplicates`
keeps an arbitrary row per key, and a window keeps a deterministic one. Deduplicate early,
choose the survivor explicitly, and bound streaming state with a watermark.

See also [Deduplicate raw events](../../cookbook.html#k-003) — to deduplicate raw events before loading.
