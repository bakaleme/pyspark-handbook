---
title: Spark Architecture Interview Questions
summary: Driver, executors, jobs, stages, tasks, shuffles and AQE, with model answers.
minutes: 26
level: Interview
tags: [interview, architecture, spark]
---

## What is it?

Architecture questions check what Spark does after you press run: driver, executors, cluster manager, jobs, stages, tasks, DAG, laziness, narrow vs wide, partitions, shuffle, fault tolerance, AQE and Spark 4.3.

## Example

A nightly job has 200 partitions: 199 tasks finish in seconds, one takes an hour. One customer owns most rows, so a shuffle by `customer_id` leaves a skewed partition: wide transformation → shuffle → skew → slow task.

## How it works

The driver starts `SparkContext`, gets executors from the cluster manager, and on an action splits the DAG at shuffle boundaries into stages. One task runs per partition.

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

1. **Driver, executors, jobs, stages, tasks.** The driver runs `main` and schedules work; executors run tasks, cache data and return results. One action is one job, split into stages at shuffles; each stage has one task per partition. Cluster managers: Standalone, YARN, Kubernetes.
2. **Lazy evaluation, DAG, Catalyst.** Transformations build a plan; actions execute it. The DAG is acyclic. Laziness lets Catalyst combine filters, prune columns, reorder joins and skip unused work, then choose a costed physical plan.
3. **Narrow vs wide; shuffle.** Narrow: each output partition depends on one input partition (`select`, `filter`, `map`, `union`). Wide: needs a shuffle (`groupBy`, non-broadcast `join`, `distinct`, `repartition`, `orderBy`). Shuffle moves rows by key via disk and network across a stage boundary.
4. **Recovery, cache, checkpoint.** A failed task is rescheduled; a lost partition is rebuilt from lineage. `checkpoint()` writes reliable storage and truncates lineage; `cache()` fills on first action. `explain("formatted")` shows the plan.
5. **AQE, skew, Spark Connect.** AQE re-optimizes at runtime with shuffle statistics: coalesces small partitions, broadcasts small joins, splits skew; on by default. Skew is one hot key; fix with salting, splitting or AQE. Spark Connect sends plans from a thin client to a Connect server over gRPC; same Catalyst engine.
6. **Databricks, Spark 4.3, ANSI.** Modern Databricks: Serverless, Unity Catalog (`catalog.schema.table`), Volumes; DBFS `/FileStore` is legacy. Spark 4.3 Stateful Real-Time Mode (`.trigger(realTime="5 minutes")`) runs stages concurrently over pipelined shuffles and needs enough task slots. Project Feather runs tiny jobs in one task and caches Arrow batches. ANSI mode: `cast('x' AS INT)` throws; use `try_cast` or `F.try_to_date`.

## Code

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

Expected output:

```output
initial partitions: 8
after repartition (shuffle): 4
rows: 4
coalesced: 2
```

## Common mistakes

- **Confusing jobs and stages.** One action is one job, which may contain several stages.
- **Expecting transformations to run.** `select`, `filter` and `withColumn` are lazy; `cache()` only marks the DataFrame.
- **Thinking more partitions are always faster.** Too many adds overhead and small files; too few leaves cores idle.
- **Assuming every join shuffles.** A broadcast join avoids the big shuffle; collecting a large result can run the driver out of memory.

## Practice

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

Architecture maps code to work: action → job → stages → tasks → partitions. Shuffles define stages, partitions define parallelism, skew shows as one slow task.

See also [DAG Execution](../03-spark-architecture/dag-execution.html) — for how Spark plans and runs a job.
