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

**Adaptive Query Execution (AQE)** re-optimizes a query plan while it runs. After a shuffle stage finishes, Spark knows the real partition sizes and can change the plan.

## Example

A job joins orders with customers. The planner estimates customers at 2 GB and picks a sort-merge join; at runtime, after a filter, customers is 8 MB, so AQE switches to a broadcast join and avoids shuffling 500 GB of orders. In the same job, 200 mostly tiny shuffle partitions are merged into 20.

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

- AQE applies at **exchange boundaries** (shuffles) and is enabled by default (`spark.sql.adaptive.enabled=true`).
- It coalesces small shuffle partitions, switches join strategies, splits skewed partitions and uses local shuffle reads.
- The plan shows `AdaptiveSparkPlan isFinalPlan=false` before execution and `true` after the final plan is chosen.
- `spark.sql.adaptive.advisoryPartitionSizeInBytes` (default 64 MB) targets partition size.
- Spark 4.3 can convert a sort-merge join to a shuffled hash join at runtime (`SPARK-58084`) and spreads NULL join keys in outer and left anti joins when `spark.sql.shuffle.spreadNullJoinKeys.enabled=true` is set.
- Project Feather (Spark 4.3, opt-in) adds shuffle-free `spark.sql.optimizer.singleTaskExecution.enabled=true` for small jobs and Arrow-native caching via the static `spark.sql.cache.serializer` config.

## Code

The input is 100,000 synthetic orders and 1,000 synthetic customers.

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

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-5 | Turns AQE and partition coalescing on, and sets a high static partition count that AQE can shrink. |
| 7-9 | Builds 100,000 synthetic orders with a customer id and amount. |
| 10 | Builds 1,000 synthetic customers. |
| 12 | Builds a join and aggregation with two shuffle boundaries where AQE may re-plan. |
| 13 | Prints the adaptive plan, showing `isFinalPlan=false` before execution. |
| 14 | Runs the query and shows three rows. |

Expected output:

```output
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- ...
   +- Exchange hashpartitioning(customer_id, 200)
      ...
```

## Common mistakes

- **Disabling AQE to "control" the plan**: you lose automatic coalescing and skew help.
- **Setting `shuffle.partitions` to 1**: AQE can merge, but it cannot split beyond the input partitions.
- **Expecting AQE to fix non-shuffle problems**: UDFs, bad file layouts and driver-side work are outside its scope.
- **Leaving `singleTaskExecution` on for big data**: it serialises work that should be parallel.

## Practice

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

AQE re-plans queries after shuffle stages using real statistics. It merges small partitions, fixes join strategies, handles skew and enables local shuffle reads. Keep it on and tune the advisory partition size. Spark 4.3 also converts sort-merge joins to shuffled hash joins and spreads NULL join keys (opt-in), while Project Feather speeds up small-data iteration.

Runnable version: [Enable Project Feather small-data execution](../../cookbook.html#n-017) in the PySpark Cookbook.
