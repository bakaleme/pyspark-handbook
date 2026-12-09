---
title: Common Performance Mistakes
summary: The recurring Spark anti-patterns that make jobs slow, and the fix for each one.
minutes: 16
level: Intermediate
tags: [spark, performance, anti-patterns, best-practices]
---

## What is it?

This lesson collects the mistakes that show up again and again in slow Spark jobs. Most
are not syntax errors. The job finishes, just far slower than it should.

## Why do we need it?

You cannot fix what you cannot name. Knowing the usual suspects lets you check a job in
minutes instead of profiling for days. Each mistake below has a clear symptom and a
simple fix.

## A simple real-world example

A nightly job takes four hours. A review finds:

- `collect()` on a 50 GB DataFrame to filter it in Python.
- 200 shuffle partitions for 2 GB of data.
- A small dimension joined without broadcast.
- The same cleaned DataFrame used four times without caching.
- Output written as 40,000 tiny files.

None of these is a bug. Together they explain the four hours. The fixed job takes
20 minutes.

## How it works

```text
symptom                    likely cause                 first fix
─────────────────────────────────────────────────────────────────────
driver OOM                 collect / toPandas           aggregate in Spark
long stage, few tasks      shuffle partitions too low  raise or enable AQE
one task much slower       skew                         broadcast / salt
many exchanges             unnecessary shuffles         filter, broadcast
many small files           too many partitions on write coalesce before write
repeated work              no cache for reused df       persist + unpersist
slow per-row logic         Python UDF                   built-in functions
```

Work through it in order: measure with the Spark UI, find the longest stage, check the
explain plan, then apply one fix at a time.

## PySpark syntax

```python
from pyspark.sql import functions as F

# bad: pull everything to the driver
rows = df.collect()
filtered = [r for r in rows if r.amount > 100]

# good: filter in Spark
filtered = df.filter(F.col("amount") > 100)

# bad: a Python loop of withColumn
result = df
for name in names:
    result = result.withColumn(name, F.lit(None))

# good: one select
result = df.select("*", *[F.lit(None).alias(n) for n in names])
```

## Commonly used code

```python
import os
import tempfile

from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
out_path = os.path.join(tmp, "out")
spark.conf.set("spark.sql.shuffle.partitions", "8")

orders = spark.range(0, 100000).selectExpr(
    "id as order_id",
    "id % 100 as customer_id",
    "cast(id % 1000 as double) as amount",
)
customers = spark.range(0, 100).selectExpr(
    "id as customer_id", "concat('customer-', id) as name"
)

# 1. filter first
paid = orders.filter(F.col("amount") > 100)

# 2. broadcast the small dimension
enriched = paid.join(F.broadcast(customers), "customer_id")

# 3. reuse without recomputation
enriched.cache()
enriched.groupBy("customer_id").count().orderBy(F.col("count").desc()).show(3)
enriched.select("order_id", "amount").show(3)
enriched.unpersist()

# 4. few files on write
enriched.coalesce(4).write.mode("overwrite").parquet(out_path)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 20 | Removes rows before any join or shuffle. |
| 23 | Joins without shuffling the small dimension. |
| 26 | Keeps the reused result for the next actions. |
| 32 | Writes 4 files instead of one per partition. |

## Sample input

```text
orders: 100,000 rows (order_id, customer_id, amount)
customers: 100 rows (customer_id, name)
```

## Expected output

```output
+-----------+-----+
|customer_id|count|
+-----------+-----+
|         42| 1000|
|         17| 1000|
|         73| 1000|
+-----------+-----+

+--------+------+
|order_id|amount|
+--------+------+
|     101| 101.0|
|     102| 102.0|
|     103| 103.0|
+--------+------+
```

## Common mistakes

- **`collect()` or `toPandas()` on big data**: the driver is not a data store.
- **Calling `count()` many times**: each call is a full job. Count once and reuse.
- **Filtering after a join**: filter each input first.
- **Joining a small table without broadcast**: wasted shuffle.
- **Caching everything**: memory pressure and eviction. Cache only reused data.
- **`repartition(1)` or `coalesce(1)` before writing**: one task for everything.
- **A Python UDF for something built-in**: it blocks Catalyst and codegen.
- **Looping `withColumn` hundreds of times**: the plan grows and analysis slows.
- **Ignoring skew**: adding partitions does not split a hot key.
- **Leaving 200 shuffle partitions for small data**: hundreds of near-empty tasks.
- **Writing thousands of small files**: slow reads later.
- **Not reading `explain()` or the UI**: guessing instead of measuring.

## Performance tips

- Measure first: Spark UI, then explain plan.
- Fix the longest stage, not the most visible code.
- Change one thing at a time and compare.
- Prefer built-ins, broadcast small sides, filter early and size partitions.
- Keep file sizes healthy and partition on filtered columns.
- Re-test after data grows; yesterday's good setting may be today's bottleneck.

## Interview questions

1. Why is `collect()` dangerous on a large DataFrame?
2. What is wrong with calling `withColumn` in a loop?
3. When does caching hurt instead of help?
4. Why is a Python UDF slower than a built-in function?
5. How do you decide the number of shuffle partitions?

## Practice exercises

```quiz
{
  "question": "Which change removes a shuffle when joining a 5 MB dimension to a 1 TB fact table?",
  "options": ["Increase shuffle partitions", "Broadcast the dimension", "Cache the fact table", "Coalesce to 1"],
  "answer": 1,
  "explanation": "Broadcasting replicates the small side so the big fact table is joined locally without a shuffle."
}
```

```exercise
{
  "title": "Fix a slow snippet",
  "prompt": "Replace collect-then-filter with a Spark filter, and add a broadcast to the small join.",
  "starter": "rows = df.collect()\nfiltered = [r for r in rows if r.amount > 100]\njoined = filtered.join(small, \"id\")",
  "solution": "filtered = df.filter(F.col(\"amount\") > 100)\njoined = filtered.join(F.broadcast(small), \"id\")",
  "explanation": "The filter stays in Spark, and the small side is broadcast instead of shuffled."
}
```

## Summary

Most slow jobs come from a short list: pulling data to the driver, shuffling too much,
joining without broadcast, caching the wrong things, using Python UDFs and writing tiny
files. Measure with the UI, fix one cause at a time, and re-check.

See also [Avoid collect on large DataFrames](../../cookbook.html#j-011) — to avoid collecting a large DataFrame to the driver.
