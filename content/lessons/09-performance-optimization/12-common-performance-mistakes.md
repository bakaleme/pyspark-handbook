---
title: Common Performance Mistakes
summary: The recurring Spark anti-patterns that make jobs slow, and the fix for each one.
minutes: 16
level: Intermediate
tags: [spark, performance, anti-patterns, best-practices]
---

## What is it?

This lesson collects the mistakes that show up again and again in slow Spark jobs. Most are not syntax errors: the job finishes, just far slower than it should.

## Example

A nightly job takes four hours. A review finds `collect()` on a 50 GB DataFrame, 200 shuffle partitions for 2 GB of data, a small dimension joined without broadcast, a reused DataFrame never cached, and 40,000 tiny output files. None is a bug, but together they explain the four hours; the fixed job takes 20 minutes.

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

Work through it in order: measure with the Spark UI, find the longest stage, check the explain plan, then apply one fix at a time.

## Code

The input is 100,000 synthetic orders and 100 customers.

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

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile`. |
| 4 | Imports the functions module as `F`. |
| 6-8 | Creates a temporary output path and sets 8 shuffle partitions. |
| 10-14 | Builds 100,000 orders. |
| 15-17 | Builds 100 customers. |
| 19-20 | Filters rows before any join or shuffle. |
| 22-23 | Joins without shuffling the small dimension. |
| 25-26 | Marks the reused result for caching. |
| 27-29 | Runs two actions on the cache and then releases it. |
| 31-32 | Writes 4 files instead of one per partition. |

Expected output:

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
- **Joining a small table without broadcast**: wasted shuffle.
- **Caching everything**: memory pressure and eviction. Cache only reused data.
- **A Python UDF for something built-in**: it blocks Catalyst and codegen.

## Practice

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

Most slow jobs come from a short list: pulling data to the driver, shuffling too much, joining without broadcast, caching the wrong things, using Python UDFs and writing tiny files. Measure with the UI, fix one cause at a time, and re-check.

See also [Avoid collect on large DataFrames](../../cookbook.html#j-011).
