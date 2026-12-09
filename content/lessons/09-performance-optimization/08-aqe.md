---
title: Adaptive Query Execution (AQE)
summary: Let Spark re-plan a query at runtime using the real shuffle statistics.
minutes: 15
level: Advanced
tags: [spark, performance, aqe, shuffle, joins, skew]
video: aqe
videoCaption: "Adaptive Query Execution changes the plan using runtime statistics."
chapters:
  - { time: 0, label: "The plan is built before any data is read" }
  - { time: 5, label: "AQE collects real statistics while the job r…" }
  - { time: 12, label: "48 million rows on one side, 190 on the other" }
  - { time: 22, label: "The tiny side is broadcast to every task" }
  - { time: 29, label: "No shuffle of the big table" }
  - { time: 33, label: "Small shuffle partitions get coalesced too" }
  - { time: 39, label: "Fewer, bigger partitions mean fewer tasks" }
  - { time: 43, label: "AQE re-plans the query at runtime, using facts" }
---

## What is it?

**Adaptive Query Execution (AQE)** re-optimizes a query plan while it runs. After a
shuffle stage finishes, Spark knows the real partition sizes and can change the plan.

It does four things:

1. Coalesces many small shuffle partitions into fewer ones.
2. Switches join strategies when the real sizes differ from the estimates.
3. Splits and handles skewed join partitions.
4. Uses local shuffle readers to avoid extra network fetches.

Spark 4.3 extends AQE further:

5. Converts a sort-merge join to a **shuffled hash join** at runtime when the real sizes make hashing cheaper (`SPARK-58084`), and removes redundant local sorts left behind under skew join splits.
6. Spreads NULL join keys across partitions in outer and left anti joins when `spark.sql.shuffle.spreadNullJoinKeys.enabled=true` is set (opt-in), so one giant NULL partition cannot stall the stage.

## Why do we need it?

Static planning relies on table statistics and estimates. Those estimates are often
wrong, especially after filters and joins.

Without AQE, you tune `spark.sql.shuffle.partitions` by hand, add hints, and hope the
sizes are right. With AQE, Spark measures and adjusts.

## A simple real-world example

A job joins orders with customers. The planner estimates customers at 2 GB and picks a
sort-merge join. At runtime, after a filter, customers is 8 MB. AQE switches to a
broadcast join and avoids shuffling 500 GB of orders.

In the same job, 200 shuffle partitions are mostly tiny. AQE merges them into 20.

## How it works

```text
query ──▶ initial physical plan
              │
        shuffle stage runs
              │
        real statistics collected
              │
        re-optimize ──▶ coalesce partitions
                    ──▶ switch join strategy
                    ──▶ split skewed partitions
                    ──▶ local shuffle read
              │
        next stage runs
```

- AQE applies at **exchange boundaries** (shuffles).
- It is enabled by default in modern Spark (`spark.sql.adaptive.enabled=true`).
- The plan shows `AdaptiveSparkPlan isFinalPlan=false` before execution and `true`
  after the final plan is chosen.
- `spark.sql.adaptive.advisoryPartitionSizeInBytes` (default 64 MB) targets partition size.
- Spark 4.3 can also convert a sort-merge join to a shuffled hash join at runtime (`SPARK-58084`) and drops redundant local sorts produced by skew splits.
- NULL join keys all hash to one partition. In Spark 4.3, `spark.sql.shuffle.spreadNullJoinKeys.enabled=true` (opt-in) spreads NULL keys for outer and left anti joins across partitions instead.

### Project Feather (Spark 4.3): fast iteration on small data

AQE fixes plan shape; **Project Feather** removes shuffle overhead entirely for small, interactive jobs. Both parts are opt-in:

- `spark.sql.optimizer.singleTaskExecution.enabled=true` runs eligible queries shuffle-free in a single task — ideal for tiny dev/test datasets and notebooks.
- `spark.sql.cache.serializer=org.apache.spark.sql.execution.columnar.ArrowCachedBatchSerializer` caches batches in Arrow-native form, so cached DataFrames skip columnar (de)serialisation round-trips. This one is a static config: set it when you create the session (builder `.config(...)` or `--conf`), because `spark.conf.set` after startup is rejected.

These are iteration aids, not production defaults: single-task execution deliberately gives up parallelism, so keep it off for data that needs a cluster.

## PySpark syntax

```python
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
spark.conf.set("spark.sql.adaptive.advisoryPartitionSizeInBytes", "64MB")

# Spark 4.3: spread NULL join keys (outer / left anti joins) instead of one NULL partition
spark.conf.set("spark.sql.shuffle.spreadNullJoinKeys.enabled", "true")

# Project Feather (Spark 4.3, opt-in): shuffle-free single-task runs + Arrow-native cache
spark.conf.set("spark.sql.optimizer.singleTaskExecution.enabled", "true")
# The cache serializer is a static config: set it when the session is created, not with conf.set
spark = (
    SparkSession.builder
    .config("spark.sql.cache.serializer",
            "org.apache.spark.sql.execution.columnar.ArrowCachedBatchSerializer")
    .getOrCreate()
)
```

## Commonly used code

```python
from pyspark.sql import functions as F

spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")
spark.conf.set("spark.sql.shuffle.partitions", "200")

orders = spark.range(0, 100000).selectExpr(
    "id as order_id", "id % 1000 as customer_id", "cast(id % 100 as double) as amount"
)
customers = spark.range(0, 1000).selectExpr("id as customer_id", "concat('name-', id) as name")

result = orders.join(customers, "customer_id").groupBy("customer_id").agg(F.sum("amount"))
result.explain()
result.show(3)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-5 | Turns AQE and partition coalescing on, and sets a high static partition count that AQE can shrink. |
| 7-9 | Builds 100,000 synthetic orders with a customer id and amount. |
| 10 | Builds 1,000 synthetic customers. |
| 12 | Builds a join and aggregation with two shuffle boundaries where AQE may re-plan. |
| 13 | Prints the adaptive plan, showing `isFinalPlan=false` before execution. |
| 14 | Runs the query and shows three rows. |

## Sample input

```text
orders: 100,000 rows (order_id, customer_id, amount)
customers: 1,000 rows (customer_id, name)
```

## Expected output

```output
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- ...
   +- Exchange hashpartitioning(customer_id, 200)
      ...
```

After execution the same query can show fewer partitions and a different join strategy.

## Common mistakes

- **Disabling AQE to "control" the plan**: you lose automatic coalescing and skew help.
- **Setting `shuffle.partitions` to 1**: AQE can merge, but it cannot split beyond the
  input partitions.
- **Expecting AQE to fix non-shuffle problems**: UDFs, bad file layouts and driver-side
  work are outside its scope.
- **Reading a partial plan as final**: `isFinalPlan=false` means it can still change.
- **Fighting hints**: explicit hints may override what AQE would choose.
- **Leaving Feather's single-task mode on for big data**: `spark.sql.optimizer.singleTaskExecution.enabled=true` is an opt-in small-data iteration aid; on production-sized data it serialises work that should be parallel.
- **Blaming the join for NULL-key skew**: when almost every key is null in an outer or left anti join, rows pile into one partition. Spark 4.3 `spreadNullJoinKeys` spreads them — but it is opt-in, so check the setting first.

## Performance tips

- Leave AQE on and tune `advisoryPartitionSizeInBytes` for your data size.
- Keep `shuffle.partitions` high enough to allow splitting; let AQE merge.
- Use AQE skew handling together with good key design.
- Check the final plan in the SQL tab of the Spark UI.
- Revisit manual hints after AQE is enabled; some are no longer needed.
- In Spark 4.3, let AQE convert sort-merge joins to shuffled hash joins when sizes suit hashing, and check whether `spreadNullJoinKeys.enabled` helps outer/left-anti joins dominated by null keys.
- For notebook-scale iteration only, try Project Feather: `singleTaskExecution.enabled=true` plus the Arrow cache serializer (`ArrowCachedBatchSerializer`).

## Interview questions

1. What does AQE re-optimize?
2. Which Spark version enabled AQE by default?
3. How does AQE handle skew?
4. What does `advisoryPartitionSizeInBytes` control?
5. Why can AQE switch a sort-merge join to a broadcast join?
6. What new join conversion did Spark 4.3 add to AQE (`SPARK-58084`), and what redundant work does it remove under skew splits?
7. How does `spreadNullJoinKeys` help, and for which join types?
8. What are the two opt-in Project Feather settings, and when should you *not* use them?

## Practice exercises

```quiz
{
  "question": "At what point can AQE change the plan?",
  "options": ["Before the query starts only", "After a shuffle stage produces statistics", "Only when the job fails", "Only in local mode"],
  "answer": 1,
  "explanation": "AQE uses the materialized shuffle statistics to re-plan the remaining stages."
}
```

```exercise
{
  "title": "Enable AQE settings",
  "prompt": "Enable AQE, partition coalescing and skew join handling in the session.",
  "starter": "spark.conf.set(...)",
  "solution": "spark.conf.set(\"spark.sql.adaptive.enabled\", \"true\")\nspark.conf.set(\"spark.sql.adaptive.coalescePartitions.enabled\", \"true\")\nspark.conf.set(\"spark.sql.adaptive.skewJoin.enabled\", \"true\")",
  "explanation": "These three settings turn on runtime re-planning, partition merging and skew splitting."
}
```

## Summary

AQE re-plans queries after shuffle stages using real statistics. It merges small
partitions, fixes join strategies, handles skew and enables local shuffle reads. Spark 4.3
AQE also converts sort-merge joins to shuffled hash joins and spreads NULL join keys (opt-in),
while Project Feather (`singleTaskExecution`, Arrow-native caching) speeds up small-data
iteration. Keep AQE on and tune the advisory partition size instead of hand-tuning every shuffle. Runnable version: [Enable Project Feather small-data execution](../../cookbook.html#n-017) in the PySpark Cookbook.
