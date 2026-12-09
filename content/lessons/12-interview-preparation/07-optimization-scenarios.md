---
title: Optimization Scenario Questions
summary: Diagnose slow jobs, skew, small files, bad joins and wasted caching like a senior engineer.
minutes: 28
level: Interview
tags: [interview, performance, tuning]
---

## What is it?

Optimization interviews give you a symptom and ask what you would do:

- "The job takes three hours; one task takes ninety minutes."
- "The job creates 50,000 tiny files."
- "We added cache and it got slower."
- "The join spills to disk."
- "A UDF is the bottleneck."

There is rarely one right answer. The interviewer scores how you measure, reason and verify.

## Why do we need it?

Production jobs cost money and time. A data engineer who can find the one skewed key in a
six-hour job is worth more than one who only writes correct code. Interviews test exactly
that: can you separate a symptom from the cause?

## A simple real-world example

A daily job reads 300 GB, joins a small customer table, groups by customer, and writes
Parquet. It normally takes 20 minutes. Today it takes 4 hours. The Spark UI shows 199 tasks
finished in 2 minutes and one task with 40 GB of input. That is skew, not size. The fix is to
broadcast the small side or salt the hot key, then measure again.

## How it works

Use a loop instead of guessing:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Measure</span><span class="flow-arrow">→</span><span class="flow-box">Locate stage</span><span class="flow-arrow">→</span><span class="flow-box">Hypothesis</span><span class="flow-arrow">→</span><span class="flow-box">Fix</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Re-measure</span></div>
  <figcaption>Every change needs a before and after number, or it is just a guess.</figcaption>
</figure>

```diagram
{"name": "shuffle", "caption": "Most slow stages sit around a shuffle: data is redistributed by key before the next stage.", "alt": "Rows redistributed by key across partitions during a shuffle"}
```

Where to look in the Spark UI:

| Tab | Question it answers |
| --- | --- |
| Jobs | Which action is slow? |
| Stages | Which stage dominates? |
| Tasks | Is one task much larger than the rest? |
| SQL | Which plan node spills or shuffles? |
| Storage | Is cached data actually used? |
| Executors | Is it CPU, memory, disk or network bound? |

## PySpark syntax

```python
# Adaptive optimizations (on by default in current Spark)
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")

# Join and partition knobs
spark.conf.get("spark.sql.autoBroadcastJoinThreshold")
spark.conf.set("spark.sql.shuffle.partitions", "200")
df.hint("broadcast")
df.repartition(8, "customer_id")
df.coalesce(2)
df.explain("formatted")
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–3 | Standard-library helpers for files and temporary directories. |
| 5 | Creates a temporary directory that is deleted at the end. |
| 6–7 | Defines two paths: the messy output and the compacted output. |
| 9 | Writes 100 rows as 8 partitions, so 8 small files. |
| 10 | Counts the files in the raw directory. |
| 12 | Reads them back and coalesces to 2 partitions before writing. |
| 13 | Counts the files in the compacted directory. |
| 14 | Proves the row count did not change during compaction. |

## Sample input

```text
spark.range(0, 100, numPartitions=8)
→ 100 rows spread over 8 partitions
```

## Expected output

```output
files before: 8
files after: 2
rows preserved: 100
```

## Common mistakes

- **Optimizing without measuring.** Change one thing and compare.
- **Increasing partitions blindly.** More partitions can mean more overhead.
- **Caching everything.** Cache only reused DataFrames, and unpersist them.
- **Calling `collect()` to inspect data.** Use `show`, `take` or the UI.
- **Keeping a Python UDF on the hot path.** Built-ins usually win by a lot.
- **Ignoring the shuffle.** Most slow stages are wide transformations.
- **Setting `spark.sql.shuffle.partitions` to 1 to "fix" small files.**
- **Blaming the cluster before checking skew.**
- **Broadcasting a table that is too large**, causing executor OOM.

## Performance tips

- Target roughly 128 MB per partition; let AQE coalesce.
- Broadcast dimensions under the threshold.
- Filter and select before joins and windows.
- Prefer Parquet/ORC with predicate pushdown and pruning.
- Compact small files and avoid over-partitioning the write.
- Use `explain` to confirm the plan you expect.
- Watch for spills in the SQL tab: they mean memory pressure.
- Repartition before writing to control file count, coalesce to reduce without a shuffle.

## Interview questions

**1. One task is much slower than the rest. What do you do?**

Check the task input size in the Spark UI. If one partition is far larger, it is skew. Find
the hot key with `groupBy(key).count().orderBy(desc)`. Then broadcast the small side, salt the
hot key, or enable AQE skew join. Verify the stage time after the change.

**2. The job has 2000 shuffle partitions for 2 GB of data. Problem?**

Too many small partitions: scheduling overhead and small output files. Lower
`spark.sql.shuffle.partitions` or let AQE coalesce partitions. Target about 128 MB each.

**3. The output has 50,000 tiny files. How do you fix it?**

Reduce partitions before writing, avoid `partitionBy` on high-cardinality columns, and
compact existing data with a rewrite job. `maxRecordsPerFile` controls file size when you
need more files.

**4. A UDF dominates the stage. Options?**

Rewrite with built-in functions first. If the logic is truly custom, use a Pandas UDF
(vectorized) instead of a row-at-a-time UDF, reduce the data before the UDF, and consider
`applyInPandas` for grouped work.

**5. We cached a DataFrame and the job got slower. Why?**

The cache was never reused, or it was reused after eviction, so the cost of materializing it
was wasted. Cache only DataFrames used in several actions, check the Storage tab, and
`unpersist()` when done.

**6. A join spills to disk. What do you check?**

Join key cardinality and skew, the size of the smaller side (can it broadcast?), the shuffle
partition count, and whether filters were pushed before the join. Reducing columns before
the join also shrinks the shuffle.

**7. What does AQE actually do?**

It optimizes at runtime with real shuffle statistics: coalesces small partitions, switches
sort-merge joins to broadcast when a side turns out small, splits skewed partitions, and can
optimize empty relations. It complements, not replaces, good partitioning and filtering.

**8. The driver runs out of memory. Likely cause?**

A `collect()`, `toPandas()`, or a large broadcast of driver-side data. Keep results small and
aggregate on the cluster.

**9. Executors run out of memory. Causes?**

Skewed partitions, too-large broadcasts, excessive caching, wide rows, or too few partitions
with huge tasks. Check the executor tab for spills and GC time. Fix the data shape before
raising memory.

**10. How do you choose the number of partitions?**

Start from input size / 128 MB, clamp it with available cores, and adjust after seeing the
UI. Too few means idle cores; too many means tiny tasks.

**11. `repartition` vs `coalesce`?**

`repartition` does a full shuffle and can increase or decrease partitions, optionally by
column. `coalesce` only merges existing partitions and avoids a shuffle; it cannot increase
the count. Use `coalesce` before a small write and `repartition` before a join on a key.

**12. How do you detect a bad query plan?**

`df.explain("formatted")`: look for repeated `Exchange`, `SortMergeJoin` where a broadcast
was expected, missing pushed filters, and `CartesianProduct`. Compare with the SQL tab's
runtime metrics.

## Practice exercises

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

Optimization is a loop: measure, find the stage, form a hypothesis, change one thing, measure
again. Skew, shuffle and small files explain most slow jobs. The best answer in an interview
names the evidence you would look at, not just the config you would set.

See also [Mitigate data skew by salting a key](../../cookbook.html#j-007) — to work through a data skew scenario.
