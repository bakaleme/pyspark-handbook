---
title: Optimization Scenario Questions
summary: Diagnose slow jobs, skew, small files, bad joins and wasted caching like a senior engineer.
minutes: 28
level: Interview
tags: [interview, performance, tuning]
---

## What is it?

Optimization interviews give a symptom and ask what you would do: one slow task, 50,000 tiny files, cache that made things slower, a join spilling to disk, a UDF bottleneck. Rarely one right answer; the interviewer scores how you measure, reason and verify.

## Example

A daily job normally takes 20 minutes but today takes 4 hours. The Spark UI shows 199 tasks done in 2 minutes and one with 40 GB of input: skew, not size. Broadcast the small side or salt the hot key, then re-measure.

## How it works

Use a loop instead of guessing: measure, locate the stage, form a hypothesis, fix one thing, re-measure.

```diagram
{"name": "shuffle", "caption": "Most slow stages sit around a shuffle: data is redistributed by key before the next stage.", "alt": "Rows redistributed by key across partitions during a shuffle"}
```

| Tab | Question it answers |
| --- | --- |
| Jobs | Which action is slow? |
| Stages | Which stage dominates? |
| Tasks | Is one task much larger than the rest? |
| SQL | Which plan node spills or shuffles? |
| Storage | Is cached data actually used? |
| Executors | Is it CPU, memory, disk or network bound? |

1. **Skew.** One slow task: check its input size in the UI. Find the hot key with `groupBy(key).count().orderBy(desc)`. Broadcast the small side, salt or split the hot key, or enable AQE skew join; re-measure.
2. **Many partitions and small files.** 2000 shuffle partitions for 2 GB adds overhead; lower `spark.sql.shuffle.partitions` or let AQE coalesce, about 128 MB per partition. 50,000 tiny files: reduce partitions before writing, avoid `partitionBy` on high-cardinality columns, compact with a rewrite job; `maxRecordsPerFile` sets file size. Never set shuffle partitions to 1 as a fix.
3. **UDFs and caching.** A slow UDF: use built-in functions first, then a vectorized Pandas UDF, reduce data before it, or use `applyInPandas`. A cache that slowed the job was never reused or was evicted: cache only reused DataFrames, check the Storage tab, and `unpersist()` when done.
4. **Join spill, AQE, OOM.** Join spill: check key skew, whether the smaller side can broadcast, partition count, pushed filters and selected columns before the join. AQE coalesces partitions, switches to broadcast joins, splits skew and optimizes empty relations at runtime. Driver OOM comes from `collect()`, `toPandas()` or large broadcasts; executor OOM from skew, big broadcasts, caching or huge tasks. Fix data shape before memory.
5. **Partitions and bad plans.** Size partitions from input / 128 MB, clamped by cores, then tune from the UI. `repartition` shuffles and can change the count; `coalesce` only merges without a shuffle. `explain("formatted")` should show no repeated `Exchange`, unexpected `SortMergeJoin`, missing filters or `CartesianProduct`.

## Code

```python
import glob
import os
import tempfile

with tempfile.TemporaryDirectory() as tmp:
    raw = os.path.join(tmp, "events")
    compact = os.path.join(tmp, "events_compact")

    spark.range(0, 100, numPartitions=8).write.mode("overwrite").parquet(raw)
    print("files before:", len(glob.glob(os.path.join(raw, "*.parquet"))))

    spark.read.parquet(raw).coalesce(2).write.mode("overwrite").parquet(compact)
    print("files after:", len(glob.glob(os.path.join(compact, "*.parquet"))))
    print("rows preserved:", spark.read.parquet(compact).count())
```

| Line | What it does |
| --- | --- |
| 1-3 | Standard-library helpers for files and temporary directories. |
| 5 | Creates a temporary directory that is deleted at the end. |
| 6-7 | Defines two paths: the messy output and the compacted output. |
| 9 | Writes 100 rows as 8 partitions, so 8 small files. |
| 10 | Counts the files in the raw directory. |
| 12 | Reads them back and coalesces to 2 partitions before writing. |
| 13 | Counts the files in the compacted directory. |
| 14 | Proves the row count did not change during compaction. |

Expected output:

```output
files before: 8
files after: 2
rows preserved: 100
```

## Common mistakes

- **Optimizing without measuring.** Change one thing and compare.
- **Caching everything.** Cache only reused DataFrames and unpersist them.
- **Increasing partitions blindly.** More partitions can mean more overhead; setting shuffle partitions to 1 to fix files is not the answer.
- **Keeping a Python UDF on the hot path.** Built-ins win; broadcasting a too-large table can cause executor OOM.

## Practice

```quiz
{
  "question": "A stage has 200 tasks: 199 take 30 seconds and one takes 40 minutes. What is the most likely cause?",
  "options": ["Too few partitions", "Data skew on one key", "Driver memory", "Slow disk on every node"],
  "answer": 1,
  "explanation": "One oversized partition points to a hot key. Check task input size and the key distribution, then broadcast, salt or enable AQE skew join."
}
```

```exercise
{
  "title": "Reduce partitions without a shuffle",
  "prompt": "A DataFrame has 8 partitions. Before writing, reduce it to 2 partitions with the cheapest operation and print the result.",
  "starter": "df = spark.range(0, 100, numPartitions=8)\nprint(df.rdd.getNumPartitions())\n",
  "solution": "df = spark.range(0, 100, numPartitions=8)\nprint(df.rdd.getNumPartitions())\nreduced = df.coalesce(2)\nprint(reduced.rdd.getNumPartitions())",
  "explanation": "coalesce merges partitions without a full shuffle. repartition(2) would also work but pays for a shuffle."
}
```

## Summary

Optimization is a loop: measure, find the stage, hypothesize, change one thing, re-measure. Skew, shuffle and small files explain most slow jobs; name the evidence you would check.

See also [Mitigate data skew by salting a key](../../cookbook.html#j-007) — to work through a data skew scenario.
