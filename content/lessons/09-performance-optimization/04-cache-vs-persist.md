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

`cache` and `persist` store the result of a DataFrame so later actions reuse it instead of recomputing it from the source. `cache()` is shorthand for `persist(MEMORY_AND_DISK)`; `persist()` lets you choose the storage level.

## Example

An analyst cleans 20 GB of events, then runs three queries: counts by type, top users, and a join with users. Without caching, the clean step runs three times; with caching, it runs once and the three queries reuse the result.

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

- Caching is lazy: the first action fills the cache.
- Partitions can be evicted when memory is full; Spark recomputes them from lineage.
- `cache()` keeps the lineage; `checkpoint()` truncates it.
- The Storage tab in the Spark UI shows cached size and fraction, and `spark.catalog.clearCache()` clears everything.
- Spark 4.3 can cache Arrow-native batches with `spark.sql.cache.serializer=org.apache.spark.sql.execution.columnar.ArrowCachedBatchSerializer`, set as a static session config.

## Code

The input is a 100,000-row synthetic events DataFrame.

```python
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

| Line | What it does |
| --- | --- |
| 1 | Imports `StorageLevel`. |
| 3-5 | Builds a 100,000-row events DataFrame. |
| 7 | Marks the DataFrame to be kept in memory, spilling to disk if needed. |
| 8 | Prints whether the DataFrame is marked as cached. |
| 10-11 | Builds two aggregations that will read from the cache. |
| 13-14 | Runs both aggregations; the first fills the cache, the second reuses it. |
| 16-17 | Frees the cached blocks and reports that the DataFrame is no longer cached. |

Expected output:

```output
cached: True
cached: False
```

## Common mistakes

- **Caching a DataFrame used only once**: it adds memory pressure with no benefit.
- **Caching the raw input instead of the cleaned result**: cache after the expensive work.
- **Forgetting `unpersist`**: long-running apps keep blocks that are no longer needed.
- **Assuming the cache is always in memory**: eviction happens and data is recomputed.

## Practice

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

`cache` and `persist` keep a reused DataFrame's result so later actions skip recomputation. Cache only reused, expensive DataFrames and unpersist when done.

See also [Persist with a storage level and unpersist](../../cookbook.html#j-003).
