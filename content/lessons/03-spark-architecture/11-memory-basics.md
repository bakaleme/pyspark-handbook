---
title: Memory Basics
summary: See how Spark divides executor memory between execution, storage and user data, and avoid out-of-memory failures.
minutes: 15
level: Beginner
tags: [spark, memory, performance, caching]
---

## What is it?

Spark runs inside the JVM, and its memory is split into regions:

- **Execution memory**: joins, sorts, aggregations, shuffle buffers.
- **Storage memory**: cached DataFrames, broadcast variables, shuffle metadata.
- **User memory**: your own objects and Python-side data.
- **Reserved memory**: a small fixed amount for the JVM.

```text
executor JVM heap
├── reserved (~300 MB)
├── user memory (1 - spark.memory.fraction)
└── unified memory (spark.memory.fraction, default 0.6)
    ├── execution
    └── storage
```

## Why do we need it?

Out-of-memory errors, long garbage collection pauses and disk spills all come from memory
pressure. Knowing which region fills up tells you whether to cache less, repartition,
increase executor memory or stop collecting data to the driver.

## A simple real-world example

A desk (executor memory) holds:

- papers you are working on (execution),
- folders you keep nearby for reuse (storage),
- your personal notes (user memory).

If the desk is full, work slows down and papers fall to the floor (spill to disk).

## How it works

```text
unified memory pool
┌────────────────────┬────────────────────┐
│ execution          │ storage            │
│ joins, sorts,      │ cached DataFrames, │
│ aggregates         │ broadcast data     │
└────────────────────┴────────────────────┘
        borrows  ←→  evicts
```

The **unified memory manager** lets execution and storage borrow from each other. Storage
can use free space, but execution can evict cached blocks when it needs memory.

Common causes of memory problems:

| Symptom | Likely cause |
| --- | --- |
| Executor OOM | large joins, skewed partitions, big cached data |
| Driver OOM | `collect()`, `toPandas()`, large broadcast values |
| Long GC time | too many objects, huge cached DataFrames |
| Disk spill | not enough execution memory for a shuffle |

Storage levels control how a DataFrame is cached:

- `MEMORY_ONLY`: fast, but partitions are recomputed if evicted.
- `MEMORY_AND_DISK`: spills to disk instead of recomputing.
- `DISK_ONLY`: slow but memory-safe.
- Serialized variants reduce memory at the cost of CPU.

## PySpark syntax

```python
from pyspark import StorageLevel

df.persist(StorageLevel.MEMORY_AND_DISK)
df.unpersist()

print(spark.conf.get("spark.executor.memory", "not set"))
print(spark.sparkContext.getExecutorMemoryStatus())
```

## Commonly used code

```python
from pyspark import StorageLevel

df = spark.range(100000)
df.persist(StorageLevel.MEMORY_AND_DISK)
print(df.count())
print(df.is_cached)
df.unpersist()
print(df.is_cached)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the storage levels. |
| 2 | Blank line between import and code. |
| 3 | Creates a 100,000-row DataFrame. |
| 4 | Marks it for caching in memory, spilling to disk if needed. |
| 5 | Runs count, which fills the cache as a side effect. |
| 6 | Prints True because the DataFrame is now marked as cached. |
| 7 | Removes the cached blocks. |
| 8 | Prints False after unpersisting. |

## Sample input

```text
range(100000)
```

## Expected output

```output
100000
True
False
```

## Common mistakes

- **Caching everything**: storage memory is limited and eviction costs recomputation.
- **Calling `cache()` and never using the DataFrame again**: wasted memory.
- **Collecting large results**: the driver heap is much smaller than the cluster.
- **Setting executor memory but not overhead**: Python workers need
  `spark.executor.pyspark.memory` or `spark.executor.memoryOverhead` too.
- **Ignoring skew**: one huge partition can OOM even with plenty of total memory.

## Performance tips

- Cache only DataFrames reused across multiple actions.
- Unpersist when done.
- Prefer `MEMORY_AND_DISK` for large cached data.
- Reduce shuffle size before joins and aggregations.
- Watch GC time and spill in the Spark UI.
- Give executors fewer cores if GC becomes the bottleneck.

## Interview questions

1. What is the difference between execution and storage memory?
2. What does the unified memory manager allow?
3. When would you use `MEMORY_AND_DISK` over `MEMORY_ONLY`?
4. What causes driver OOM in PySpark?
5. How does skew lead to executor OOM?

## Practice exercises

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

Executor memory is shared between execution, storage and user data. The unified manager
lets storage and execution borrow from each other. Cache only what you reuse, unpersist
when done, avoid collecting large results, and check spills and GC time in the Spark UI.

See also [cache vs persist](../09-performance-optimization/cache-vs-persist.html) — for keeping reused data in memory on purpose.
