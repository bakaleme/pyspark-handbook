---
title: Memory Basics
summary: See how Spark divides executor memory between execution, storage and user data, and avoid out-of-memory failures.
minutes: 15
level: Beginner
tags: [spark, memory, performance, caching]
---

## What is it?

Spark runs inside the JVM and splits executor memory into regions: **execution** for joins, sorts and aggregations; **storage** for cached DataFrames and broadcast variables; **user memory** for your own objects and Python data; and a small fixed **reserved** amount for the JVM.

## Example

A desk holds papers you are working on (execution), folders you keep nearby (storage) and your personal notes (user memory). When the desk is full, work slows down and papers fall to the floor (spill to disk).

## How it works

The **unified memory manager** lets execution and storage borrow from each other. Storage can use free space, but execution can evict cached blocks when it needs memory.

| Symptom | Likely cause |
| --- | --- |
| Executor OOM | large joins, skewed partitions, big cached data |
| Driver OOM | `collect()`, `toPandas()`, large broadcast values |
| Long GC time | too many objects, huge cached DataFrames |
| Disk spill | not enough execution memory for a shuffle |

Storage levels control caching. `MEMORY_ONLY` is fast but recomputes evicted partitions. `MEMORY_AND_DISK` spills to disk instead. `DISK_ONLY` is slow but memory-safe, and serialized variants save memory at the cost of CPU.

## Code

```python
from pyspark import StorageLevel

df = spark.range(100000)
df.persist(StorageLevel.MEMORY_AND_DISK)
print(df.count())
print(df.is_cached)
df.unpersist()
print(df.is_cached)
```

| Line | What it does |
| --- | --- |
| 1 | Imports the storage levels. |
| 3 | Creates a 100,000-row DataFrame. |
| 4 | Marks it for caching in memory, spilling to disk if needed. |
| 5 | Runs count, which fills the cache as a side effect. |
| 6 | Prints True because the DataFrame is now marked as cached. |
| 7 | Removes the cached blocks. |
| 8 | Prints False after unpersisting. |

Expected output:

```output
100000
True
False
```

## Common mistakes

- **Caching everything.** Storage memory is limited and eviction costs recomputation.
- **Calling `cache()` and never using the DataFrame again.** It wastes memory.
- **Collecting large results.** The driver heap is much smaller than the cluster.
- **Ignoring skew.** One huge partition can OOM even with plenty of total memory.

## Practice

```quiz
{
  "question": "Which memory area holds cached DataFrames?",
  "options": ["Execution memory", "Storage memory", "Reserved memory", "User memory"],
  "answer": 1,
  "explanation": "Cached blocks live in storage memory, which shares a unified pool with execution memory."
}
```

```exercise
{
  "title": "Cache, use, release",
  "prompt": "Create a range of 10,000, persist it to memory and disk, count it, then unpersist.",
  "starter": "from pyspark import StorageLevel\ndf = spark.range(10000)\n# persist, count, unpersist",
  "solution": "from pyspark import StorageLevel\ndf = spark.range(10000)\ndf.persist(StorageLevel.MEMORY_AND_DISK)\nprint(df.count())\ndf.unpersist()",
  "explanation": "The count action fills the cache, and unpersist releases it so other work can use the memory."
}
```

## Summary

Executor memory is shared between execution, storage and user data. The unified manager lets storage and execution borrow from each other. Cache only what you reuse, unpersist when done, avoid collecting large results, and check spills and GC time in the Spark UI.

See also [cache vs persist](../09-performance-optimization/cache-vs-persist.html) — for keeping reused data in memory on purpose.
