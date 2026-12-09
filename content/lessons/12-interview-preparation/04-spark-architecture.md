---
title: Spark Architecture Interview Questions
summary: Driver, executors, jobs, stages, tasks, shuffles and AQE, with model answers.
minutes: 26
level: Interview
tags: [interview, architecture, spark]
---

## What is it?

Architecture questions check whether you understand what Spark does after you press run. The
common topics are:

- driver, executors and the cluster manager
- jobs, stages and tasks
- DAG and lazy evaluation
- narrow vs wide transformations
- partitions and shuffle
- memory and fault tolerance
- Adaptive Query Execution (AQE)
- Spark Connect vs the classic driver model
- modern Databricks (Serverless, Unity Catalog) vs legacy Community Edition
- Spark 4.3 Stateful Real-Time Mode and Project Feather
- ANSI mode (`cast` vs `try_cast`)

## Why do we need it?

Architecture explains performance and failure. A job that is slow, skewed or out of memory
makes sense only when you can trace it from an action to stages, tasks and partitions.
Interviewers use these questions to separate people who can write code from people who can
operate it.

## A simple real-world example

A nightly job processes 200 partitions. 199 tasks finish in seconds; one runs for an hour.
The data is not bigger than expected. The cause is a shuffle by `customer_id` where one
customer owns most rows. Knowing the architecture lets you say: wide transformation →
shuffle → skewed partition → one slow task.

## How it works

You submit an application. The driver creates a `SparkContext`, talks to the cluster manager,
and requests executors. When an action runs, the DAG scheduler splits the plan at shuffle
boundaries into stages, and the task scheduler sends one task per partition to executors.

```diagram
{"name": "spark-architecture", "caption": "The driver plans and schedules; executors run tasks and hold cached data.", "alt": "Driver connected to a cluster manager and worker executors"}
```

| Concept | Meaning |
| --- | --- |
| Application | Driver program plus its executors |
| Job | One action (`count`, `write`, `collect`) |
| Stage | A group of tasks separated by a shuffle |
| Task | One unit of work on one partition |
| Partition | A chunk of data processed in parallel |

## PySpark syntax

```python
spark.sparkContext.master                      # e.g. local[*] or yarn
spark.sparkContext.defaultParallelism          # total cores available
df.rdd.getNumPartitions()                      # current partition count
spark.conf.get("spark.sql.shuffle.partitions") # partitions after a shuffle
df.explain("formatted")                       # logical and physical plan
```

## Commonly used code

```python
from pyspark.sql import functions as F

df = spark.range(0, 1000, numPartitions=8)
print("initial partitions:", df.rdd.getNumPartitions())

wide = df.repartition(4, F.col("id") % 4)
print("after repartition (shuffle):", wide.rdd.getNumPartitions())

grouped = wide.groupBy((F.col("id") % 4).alias("bucket")).count()
print("rows:", grouped.count())
print("coalesced:", grouped.coalesce(2).rdd.getNumPartitions())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports column functions. |
| 3 | Creates 1000 numbers in 8 explicit partitions. |
| 4 | Reads the partition count without running a job. |
| 6 | Repartitions by bucket into 4 partitions; this is a wide transformation. |
| 7 | Confirms the new partition count: 4. |
| 9 | Builds a lazy aggregate plan; nothing executes yet. |
| 10 | The `count()` action runs the job and returns four buckets. |
| 11 | `coalesce(2)` reduces partitions without a full shuffle. |

## Sample input

```text
ids: 0..999, split into 8 partitions
buckets: id % 4  →  0, 1, 2, 3
```

## Expected output

```output
initial partitions: 8
after repartition (shuffle): 4
rows: 4
coalesced: 2
```

## Common mistakes

- **Confusing jobs and stages.** One action is one job, which may contain several stages.
- **Expecting a transformation to run.** `select`, `filter` and `withColumn` are lazy.
- **Thinking more partitions are always faster.** Too many means scheduling overhead and
  small files; too few means idle cores.
- **Calling `collect()` on a large result.** The driver runs out of memory.
- **Assuming a join always shuffles.** A broadcast join avoids the big shuffle.
- **Caching without an action.** `cache()` only marks the DataFrame; the first action fills it.
- **Blaming the cluster for skew.** One hot key can make one task slower than all the rest.
- **Expecting legacy silent-null casts.** Spark 4 ANSI mode makes `cast('x' AS INT)`
  throw; use `try_cast` for dirty data.
- **Designing real-time mode without slots.** Pipelined shuffles run stages
  concurrently; too few task slots means Spark 4.3 fails fast instead of hanging.

## Performance tips

- Size partitions around 100–200 MB of processed data.
- Let AQE coalesce small shuffle partitions.
- Broadcast small dimension tables.
- Cache only reused DataFrames and unpersist when done.
- Prefer narrow transformations before a shuffle.
- Watch the Spark UI for skew: one task with far more input than the rest.
- Avoid `repartition(1)` unless you truly need a single file.
- For tiny iterative jobs, enable Project Feather
  (`spark.sql.optimizer.singleTaskExecution.enabled` +
  `ArrowCachedBatchSerializer`) instead of paying full job scheduling overhead.

## Interview questions

**1. What happens when you submit a Spark application?**

The driver starts and creates a `SparkContext`. It contacts the cluster manager, which
allocates executors. The driver builds a DAG when actions run, splits it into stages, and
schedules tasks on executors. Executors report results back; the driver finishes when all
tasks complete.

**2. Driver vs executor?**

The driver runs your `main` program, builds plans and schedules work. Executors run tasks,
store cached data, and return results. The driver is the brain; executors are the workers.

**3. Job vs stage vs task?**

An action triggers a job. A job is split into stages at shuffle boundaries. Each stage is a
set of tasks, one per partition.

**4. What is lazy evaluation and why does Spark use it?**

Transformations build a plan without touching data. Execution starts at an action. Laziness
lets Catalyst optimize the whole chain: combine filters, prune columns, reorder joins, and
avoid work that is never used.

**5. Narrow vs wide transformation?**

Narrow: each output partition depends on one input partition, no data movement. Examples:
`select`, `filter`, `map`, `union`. Wide: output depends on many input partitions and needs
a shuffle. Examples: `groupBy`, `join` (without broadcast), `distinct`, `repartition`,
`orderBy`.

**6. What is a shuffle, and why is it expensive?**

A shuffle redistributes rows by key across partitions. It writes intermediate data to disk,
moves it over the network, and reads it back. It costs CPU, disk and network, and creates a
stage boundary.

**7. How many tasks does a stage have?**

One task per active partition, roughly. `df.rdd.getNumPartitions()` shows the count for a
DataFrame's plan.

**8. What is a DAG?**

A directed acyclic graph of transformations. Spark's DAG scheduler turns it into stages; a
cycle is impossible because each transformation depends on earlier ones.

**9. Which cluster managers does Spark support?**

Standalone, Hadoop YARN and Kubernetes in current Spark releases. Local mode runs
everything in one JVM and is used for development and tests.

**10. What is AQE?**

Adaptive Query Execution re-optimizes parts of the plan at runtime using real shuffle
statistics. It can coalesce small partitions, switch to a broadcast join, and split skewed
partitions. It is enabled by default in recent Spark versions.

**11. How does Spark recover from a failed task?**

The driver reschedules the task, preferably on a different executor. If a partition must be
recomputed, Spark uses lineage: it re-runs only the transformations needed to rebuild the
lost partition. Checkpointing breaks long lineage.

**12. What is the difference between `cache()` and `checkpoint()`?**

`cache()` keeps data in memory/disk with lineage intact. `checkpoint()` writes data to a
reliable filesystem and truncates lineage, which helps recovery but costs I/O.

**13. What is Catalyst?**

Spark's query optimizer. It parses SQL or DataFrame operations into a logical plan, applies
rules (predicate pushdown, constant folding, column pruning), and produces a physical plan
chosen by cost.

**14. Spark Connect vs classic driver architecture?**

Classic: your Python code runs in the driver process with a `SparkContext` in-process;
the driver plans and ships work to executors. Spark Connect splits this over gRPC: a
thin client (local Python, IDE, or Databricks Connect) sends plans to a separate Connect
server that owns the `SparkSession`. Every operation gets an operation ID, so clients
can cancel, and inspect or debug running operations over REST — capabilities the
classic in-process model cannot offer. Same Catalyst engine underneath; Connect is an
architecture and remote-access upgrade, not a different query engine.

**15. Modern Databricks vs the legacy setup tutorials still show?**

Legacy: Community Edition, hand-created clusters, the Hive metastore, and files under
DBFS `/FileStore`. Modern Databricks Free Edition / Runtime 19: **Serverless compute**
(no cluster creation wait, Databricks Connect or notebooks talk to it), the **Unity
Catalog** three-level namespace (`catalog.schema.table`, Delta Lake by default), and
**Volumes** for files at `/Volumes/<catalog>/<schema>/<volume>/...`. DBFS `/FileStore`
and mounts are legacy and restricted on Serverless. Interview answer: name Unity
Catalog + Serverless + Volumes, and mention the legacy paths only as history.

**16. Spark 4.3 Stateful Real-Time Mode vs classic micro-batch streaming?**

Classic micro-batch: each batch runs stage by stage to a shuffle barrier — consumers
wait until producers finish. Stateful Real-Time Mode (GA in 4.3, triggered with
`.trigger(realTime="5 minutes")` where the value is the checkpoint interval) schedules
stages concurrently and uses **pipelined shuffles** (`StreamingShuffleManager` /
`PipelinedShuffleDependency`): consumers read while producers still run. That is how
streaming aggregations, `dropDuplicates` and `transformWithState` reach ~100–150 ms
P99 end-to-end latency on representative benchmarks. Cost: the cluster needs enough
task slots for all concurrent stages; Spark 4.3 fails fast if it does not have them.

**17. What is Project Feather?**

Two small-data optimizations: `spark.sql.optimizer.singleTaskExecution.enabled` runs
tiny projections/aggregations as a single task instead of a full job with scheduling
overhead, and `ArrowCachedBatchSerializer` caches intermediate batches in Arrow format
for fast reuse. Together they make iterative, small-data work (notebook exploration,
ML feature passes) dramatically faster without changing your code's semantics.

**18. Why does Spark 4's default ANSI mode change error handling?**

Spark 4 runs with `spark.sql.ansi.enabled=true` by default. A bad cast such as
`cast('x' AS INT)` now **throws** instead of silently returning `NULL`. That is safer
for correctness but breaks dirty-data pipelines written for the old silent-null
behaviour. The fix is explicit: use `try_cast` (also `F.try_to_date(...)`) where bad
input should become `NULL`, and plain `cast` where failure should fail loudly.

**19. Why can one partition be much slower than the others?**

Skew: one key has far more rows. Fixes include salting the key, splitting the hot key, or
letting AQE's skew join handling split oversized partitions.

## Practice exercises

```quiz
{
  "question": "A DataFrame has a filter, then a groupBy, then count(). How many stages does the job usually have?",
  "options": ["1", "2", "3", "One per partition"],
  "answer": 1,
  "explanation": "The filter is narrow, and groupBy needs a shuffle, which creates a stage boundary: one stage reads and shuffles, one stage finalizes the aggregate."
}
```

```exercise
{
  "title": "Count partitions around a shuffle",
  "prompt": "Create a DataFrame with 8 partitions, repartition it by id % 4 into 4 partitions, and print both counts.",
  "starter": "df = spark.range(...)\nprint(df.rdd.getNumPartitions())\nwide = df.repartition(...)\nprint(wide.rdd.getNumPartitions())",
  "solution": "df = spark.range(0, 1000, numPartitions=8)\nprint(df.rdd.getNumPartitions())\nwide = df.repartition(4, df.id % 4)\nprint(wide.rdd.getNumPartitions())",
  "explanation": "repartition is a wide transformation, so it can change the partition count; the second print shows 4."
}
```

## Summary

Architecture is the map from code to work: action → job → stages → tasks → partitions.
Shuffles define stages, partitions define parallelism, and skew shows up as one slow task.
If you can explain a slow job with these words, you are ready for architecture interviews.

See also [DAG Execution](../03-spark-architecture/dag-execution.html) — for how Spark plans and runs a job.
