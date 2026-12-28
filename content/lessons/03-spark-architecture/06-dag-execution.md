---
title: DAG Execution
summary: Follow how Spark turns a chain of transformations into a directed acyclic graph, then a physical plan.
minutes: 14
level: Beginner
tags: [spark, dag, catalyst, execution]
video: dag-execution
videoCaption: "Transformations form a DAG, split into stages at shuffle boundaries."
chapters:
  - { time: 0, label: "Your transformations build a plan, node by n…" }
  - { time: 5, label: "Each node depends on the ones before it" }
  - { time: 10, label: "The DAG is the full recipe for the result" }
  - { time: 14, label: "A groupBy must shuffle rows across the network" }
  - { time: 20, label: "Shuffles cut the DAG into stages" }
  - { time: 26, label: "Inside a stage, work pipelines without a shu…" }
  - { time: 32, label: "Each stage runs as tasks, one per partition" }
  - { time: 39, label: "Stage 2 waits for the shuffle output of stag…" }
  - { time: 46, label: "DAG · stages at shuffles · parallel tasks" }
---

## What is it?

A **DAG** is a directed acyclic graph: nodes connected by arrows with no loops. Spark builds a DAG of transformations for every job and turns it into an execution plan.

## Example

A recipe is a DAG: chop vegetables, boil water, cook pasta, combine, serve. Some steps run in parallel, and the final dish waits only for the steps it depends on.

## How it works

1. **Logical plan**: what you asked for, from the DataFrame operations.
2. **Analyzed plan**: names and types resolved.
3. **Optimized plan**: Catalyst applies rules such as filter pushdown and constant folding.
4. **Physical plan**: the chosen operators, with exchanges for shuffles.
5. **Stages and tasks**: the DAG is cut at exchanges and scheduled.

Lineage gives fault tolerance: if a partition is lost, Spark replays only the transformations that produced it. On batch jobs a shuffle is a barrier; Structured Streaming Real-Time Mode in Spark 4.3 pipelines shuffles instead.

Use `explain()` or the Spark UI to inspect the plan.

## Code

Input: `data/orders.csv` with columns `order_id`, `customer_id` and `amount`.

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
big = orders.filter(orders.amount > 100)
totals = big.groupBy("customer_id").sum("amount")
totals.explain(True)
```

| Line | What it does |
| --- | --- |
| 1 | Reads orders; builds the first node of the logical plan. |
| 2 | Adds a filter node; no data moves yet. |
| 3 | Adds a grouping and sum, which requires an exchange. |
| 4 | Prints the analyzed, optimized and physical plans. |

Expected output:

```output
== Physical Plan ==
*(2) HashAggregate(keys=[customer_id], functions=[sum(amount)])
+- Exchange hashpartitioning(customer_id, 200)
   +- *(1) HashAggregate(keys=[customer_id], functions=[partial_sum(amount)])
      +- *(1) Filter (amount > 100)
         +- FileScan csv ...
```

The exact plan text varies by version and file layout, but the shape is the same: filter first, partial aggregate, exchange, final aggregate.

## Common mistakes

- **Reading explain output as code order.** The physical plan is bottom-up.
- **Assuming every step is a stage.** Narrow steps are pipelined together.
- **Ignoring Exchange nodes.** Each one is a shuffle.
- **Re-running actions on an uncached DataFrame.** The DAG is rebuilt and executed again.

## Practice

```quiz
{
  "question": "Which component turns the DAG into an optimized physical plan?",
  "options": ["The cluster manager", "Catalyst", "The executor", "The shuffle service"],
  "answer": 1,
  "explanation": "Catalyst applies logical rules and chooses physical operators. The scheduler then splits the plan into stages."
}
```

```exercise
{
  "title": "Read a plan",
  "prompt": "Filter orders above 50, group by customer_id and sum, then print the formatted plan and find the Exchange.",
  "starter": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# build the query and explain it",
  "solution": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\nresult = orders.filter(orders.amount > 50).groupBy(\"customer_id\").sum(\"amount\")\nresult.explain(\"formatted\")",
  "explanation": "The Exchange node appears where the groupBy needs to move rows by customer_id. The filter stays below it, inside the first stage."
}
```

## Summary

Spark represents a job as a DAG, optimizes it with Catalyst and executes the physical plan in stages. The graph enables cross-step optimization, pipelining and lineage-based recovery.

See also [Lazy Evaluation](lazy-evaluation.html) — for why nothing runs until an action asks for results.
