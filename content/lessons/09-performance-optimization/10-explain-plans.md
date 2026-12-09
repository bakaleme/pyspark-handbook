---
title: Explain Plans
summary: Read Spark's physical plan to find shuffles, bad joins and missing pruning before you run the job.
minutes: 15
level: Advanced
tags: [spark, performance, explain, physical-plan, debugging]
---

## What is it?

`explain()` prints the plan Spark will execute: how it scans, filters, joins,
aggregates and shuffles your data.

```python
df.explain()
df.explain("extended")
df.explain("formatted")
```

It is the first tool to open when a job is slow.

## Why do we need it?

The code you write is not the plan that runs. Catalyst rewrites it, AQE can change it,
and joins can become shuffles you did not expect.

The plan answers concrete questions:

- Is this join broadcast or shuffled?
- Did my filter reach the scan?
- How many exchanges (shuffles) are there?
- Is the aggregation partial before the shuffle?

## A simple real-world example

A join takes 40 minutes. `explain()` shows:

```text
SortMergeJoin [customer_id], [customer_id]
:- Exchange hashpartitioning(customer_id, 200)
+- Exchange hashpartitioning(customer_id, 200)
```

Two shuffles. The customers table is only 5 MB, so adding `broadcast(customers)` turns it
into a `BroadcastHashJoin` with one exchange removed. The job drops to 6 minutes.

## How it works

```text
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- HashAggregate(keys=[country], functions=[sum(amount)])
   +- Exchange hashpartitioning(country, 200)      <-- shuffle
      +- HashAggregate(keys=[country], functions=[partial_sum(amount)])
         +- Project [country, amount]
            +- Scan parquet [country, amount]
                  PushedFilters: [GreaterThan(amount, 100.0)]
```

Read it **bottom-up**: data starts at the scan and flows up to the result.

| Node | Meaning |
| --- | --- |
| `Scan parquet` | Reads files; look for `PushedFilters`, `PartitionFilters` |
| `Filter` | Row filter after the scan |
| `Project` | Column selection or computed expressions |
| `Exchange` | A shuffle boundary |
| `HashAggregate` | Aggregation; `partial_` means map-side pre-aggregation |
| `SortMergeJoin` | Shuffled join of two sorted sides |
| `BroadcastHashJoin` | Small side replicated, no big shuffle |
| `BroadcastExchange` | The replication of the small side |
| `Window` | Window function, usually after a shuffle |
| `AdaptiveSparkPlan` | AQE wrapper; `isFinalPlan` shows if it is settled |

## PySpark syntax

```python
df.explain()              # physical plan
df.explain("extended")    # logical and physical
df.explain("formatted")   # tree with details
df.explain("cost")        # estimates
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [(1, 10, 100.0), (2, 11, 50.0), (3, 10, 75.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [(10, "Ada"), (11, "Linus")], ["customer_id", "name"]
)

print("--- shuffled join ---")
orders.join(customers, "customer_id").explain()

print("--- broadcast join ---")
orders.join(F.broadcast(customers), "customer_id").explain()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 12 | Prints the plan for a regular join; look for Exchange and SortMergeJoin. |
| 15 | Prints the plan when the small side is broadcast; look for BroadcastHashJoin. |

## Sample input

```text
orders: 3 rows (order_id, customer_id, amount)
customers: 2 rows (customer_id, name)
```

## Expected output

```output
--- shuffled join ---
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- SortMergeJoin [customer_id], [customer_id], Inner
   :- Sort [customer_id ASC]
   :  +- Exchange hashpartitioning(customer_id, 200)
   :     +- Scan ...
   +- Sort [customer_id ASC]
      +- Exchange hashpartitioning(customer_id, 200)
         +- Scan ...

--- broadcast join ---
== Physical Plan ==
AdaptiveSparkPlan isFinalPlan=false
+- BroadcastHashJoin [customer_id], [customer_id], Inner, BuildRight
   :- Scan ...
   +- BroadcastExchange ...
      +- Scan ...
```

The exact plan text differs by version and data source.

## Common mistakes

- **Reading the plan top-down**: start at the scan.
- **Ignoring `Exchange`**: each one is a shuffle.
- **Assuming the plan is final with AQE on**: check `isFinalPlan`.
- **Only reading `explain()`**: the Spark UI SQL tab shows the executed plan with
  metrics.
- **Forgetting that cached DataFrames hide the source plan**: unpersist when debugging.
- **Trusting row estimates**: they can be far from reality.

## Performance tips

- Count the `Exchange` nodes; fewer is usually better.
- Check for `BroadcastHashJoin` when one side is small.
- Check `PushedFilters` and `PartitionFilters` on scans.
- Confirm `partial_` aggregates before the shuffle.
- Compare plans before and after a change; keep the faster one.

## Interview questions

1. How do you read a physical plan?
2. What does an `Exchange` node represent?
3. What is the difference between `SortMergeJoin` and `BroadcastHashJoin`?
4. What does `partial_sum` mean in a plan?
5. Why can the plan change between `explain()` and execution?

## Practice exercises

```quiz
{
  "question": "Which node in a physical plan indicates a shuffle?",
  "options": ["Project", "Filter", "Exchange", "Scan"],
  "answer": 2,
  "explanation": "Exchange is the shuffle boundary that redistributes data between stages."
}
```

```exercise
{
  "title": "Compare join plans",
  "prompt": "Explain a normal join and a broadcast join, then say which one has fewer exchanges.",
  "starter": "orders.join(customers, \"customer_id\").explain()\n# second plan",
  "solution": "orders.join(customers, \"customer_id\").explain()\norders.join(F.broadcast(customers), \"customer_id\").explain()",
  "explanation": "The broadcast plan replaces the shuffle of the big side with a BroadcastExchange of the small side."
}
```

## Summary

An explain plan shows what Spark will actually do. Read it bottom-up, count exchanges,
check join strategies and confirm pushdown. It is the fastest way to find a missing
broadcast or an unnecessary shuffle.

See also [The Spark UI](spark-ui.html) — for viewing the same execution in the Spark UI.
