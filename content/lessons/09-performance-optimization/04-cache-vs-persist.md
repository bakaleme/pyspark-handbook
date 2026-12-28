---
title: cache vs persist
summary: Keep a reused DataFrame in memory or on disk, and know when caching helps or hurts.
minutes: 13
level: Intermediate
tags: [spark, performance, cache, persist, storage-levels]
video: cache-vs-persist
videoCaption: "Two actions read the same DataFrame"
chapters:
  - { time: 0, label: "Two actions read the same DataFrame" }
  - { time: 6, label: "Without cache, the first action runs the who…" }
  - { time: 12, label: "The second action runs the whole pipeline ag…" }
  - { time: 17, label: "clean.cache() stores the first result in mem…" }
  - { time: 22, label: "The next action reads the cache instead of s…" }
  - { time: 27, label: "cache() is persist(MEMORY_AND_DISK). persist…" }
  - { time: 32, label: "Unpersist when the DataFrame is no longer ne…" }
  - { time: 38, label: "Cache reused, expensive results — not one-of…" }
---

## What is it?

`cache` and `persist` store the result of a DataFrame so later actions reuse it instead
of recomputing it from the source.

```python
df.cache()
df.persist(StorageLevel.MEMORY_AND_DISK)
df.unpersist()
```

`cache()` is shorthand for `persist(MEMORY_AND_DISK)`. `persist()` lets you choose the
storage level.

## Why do we need it?

Spark is lazy. Every action recomputes the lineage from the source. If the same cleaned
DataFrame is used by three actions, the work happens three times.

Caching is useful when:

- The same DataFrame is used several times.
- The computation is expensive (joins, parsing, UDFs).
- The data fits in memory or on disk.

Caching is harmful when the DataFrame is used once or is too large to keep.

## A simple real-world example

An analyst cleans 20 GB of events, then runs three queries: counts by type, top users,
and a join with users. Without caching, the clean step runs three times. With caching,
it runs once and the three queries reuse the result.

## How it works

```text
df.cache()            (lazy: marks the DataFrame)
   │
df.count()            (first action: computes and stores partitions)
   │
df.filter(...)  ──┐
df.groupBy(...) ──┼─▶ read from cache when the partition is still resident
df.join(...)    ──┘
   │
df.unpersist()        (frees the stored blocks)
```

- Caching is lazy. The first action fills the cache.
- Partitions can be evicted when memory is full. Spark recomputes them from lineage.
- `cache()` keeps the lineage. `checkpoint()` truncates it.
- The Storage tab in the Spark UI shows cached size and fraction.
- `spark.catalog.clearCache()` clears everything.
- Spark 4.3 adds opt-in Arrow-native Dataset caching: set
  `spark.sql.cache.serializer=org.apache.spark.sql.execution.columnar.ArrowCachedBatchSerializer`
  as static session builder config when creating the SparkSession.

## PySpark syntax

```python
from pyspark import StorageLevel

df.cache()
df.persist(StorageLevel.MEMORY_ONLY)
df.persist(StorageLevel.MEMORY_AND_DISK)
df.persist(StorageLevel.DISK_ONLY)

df.is_cached
df.unpersist()
spark.catalog.clearCache()
```

## Commonly used code

```python
from pyspark.sql import functions as F
from pyspark import StorageLevel

events = spark.range(0, 100000).selectExpr(
    "id", "id % 10 as event_type", "id % 100 as user_id"
)

events.persist(StorageLevel.MEMORY_AND_DISK)
print("cached:", events.is_cached)

by_type = events.groupBy("event_type").count()
top_users = events.groupBy("user_id").count()

by_type.count()
top_users.count()

events.unpersist()
print("cached:", events.is_cached)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 8 | Marks the DataFrame to be kept in memory, spilling to disk if needed. |
| 9 | Prints whether the DataFrame is marked as cached. |
| 11 | Builds an aggregation that will read from the cache. |
| 17 | Frees the cached blocks. |

## Sample input

```text
100,000 rows
id | event_type | user_id
0  | 0          | 0
1  | 1          | 1
...
```

## Expected output

```output
cached: True
cached: False
```

## Common mistakes

- **Caching a DataFrame used only once**: it adds memory pressure with no benefit.
- **Caching the raw input instead of the cleaned result**: cache after the expensive work.
- **Forgetting `unpersist`**: long-running apps keep blocks that are no longer needed.
- **Assuming the cache is always in memory**: eviction happens and data is recomputed.
- **Using `cache` to fix correctness**: it changes speed, not results.
- **Caching huge data on a small cluster**: executors spill or fail.

## Performance tips

- Cache only DataFrames reused by two or more actions.
- Materialize with an action (`count()`) when you want to measure the cost.
- Use `MEMORY_AND_DISK` for large data and `DISK_ONLY` when memory is tight.
- Unpersist when done, especially in long-running applications.
- Check the Storage tab: a low cached fraction means little benefit.

## Interview questions

1. What is the difference between `cache()` and `persist()`?
2. When is a cache actually filled?
3. What happens when a cached partition is evicted?
4. How does caching differ from checkpointing?
5. When would caching make a job slower?

## Practice exercises

```quiz
{
  "question": "When does df.cache() actually store data?",
  "options": ["Immediately", "On the first action", "Only after unpersist", "When the file is written"],
  "answer": 1,
  "explanation": "Caching is lazy: the first action computes the DataFrame and stores its partitions."
}
```

```exercise
{
  "title": "Cache a reused DataFrame",
  "prompt": "Persist clean_events in memory and disk, run two aggregations, then unpersist it.",
  "starter": "clean_events.persist(...)\n# two aggregations\n# unpersist",
  "solution": "from pyspark import StorageLevel\nclean_events.persist(StorageLevel.MEMORY_AND_DISK)\nclean_events.groupBy(\"event_type\").count().show()\nclean_events.groupBy(\"user_id\").count().show()\nclean_events.unpersist()",
  "explanation": "The first aggregation fills the cache; the second reads from it; unpersist frees the blocks."
}
```

## Summary

`cache` and `persist` keep a reused DataFrame's result so later actions skip
recomputation. Cache only reused, expensive DataFrames, choose a storage level that fits
your memory, and always unpersist when done.

See also [Persist with a storage level and unpersist](../../cookbook.html#j-003) — to persist with a storage level and release it later.
