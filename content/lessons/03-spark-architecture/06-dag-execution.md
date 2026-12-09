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

A **DAG** is a directed acyclic graph: nodes connected by arrows with no loops. Spark builds
a DAG of transformations for every job, then turns it into an execution plan.

```text
read → filter → groupBy → aggregate → write
```

## Why do we need it?

The DAG captures the whole computation, not just one step. That lets Spark optimize across
steps (push filters down, combine maps), split the work into stages, and recover from a lost
partition by recomputing only its lineage. Without a DAG, every operation would run blindly
one at a time.

## A simple real-world example

A recipe is a DAG:

- chop vegetables,
- boil water,
- cook pasta,
- combine,
- serve.

Some steps can run in parallel, and the final dish depends on all of them. Spark schedules
independent branches together and waits only where a step needs another step's output.

## How it works

Spark goes through several plans:

1. **Logical plan**: what you asked for, from the DataFrame operations.
2. **Analyzed plan**: names and types resolved.
3. **Optimized plan**: Catalyst applies rules such as filter pushdown and constant folding.
4. **Physical plan**: the chosen operators, with exchanges for shuffles.
5. **Stages and tasks**: the DAG is cut at exchanges and scheduled.

```text
logical:   read → filter → aggregate
optimized: read (pushed filter) → aggregate
physical:  Scan parquet → HashAggregate (partial) → Exchange → HashAggregate (final)
DAG:       stage 1 → shuffle → stage 2
```

Lineage also gives fault tolerance: if a partition is lost, Spark replays only the
transformations that produced it.

**Spark 4.3 batch vs streaming DAGs.** In a classic batch job a shuffle is a barrier: the
next stage waits for all shuffle output. Structured Streaming **Real-Time Mode** in Spark 4.3
uses pipelined shuffles with concurrent stage scheduling, so producer and consumer stages
run simultaneously instead of blocking at shuffle barriers. That is how streaming
aggregations reach ~100 ms latency. Batch DAGs still show the classic stage barrier.

To inspect a DAG, use `explain()` (above), the **Spark UI** Jobs/Stages pages locally, or
the **Databricks Query Profile** in a notebook, which draws the same physical plan as a
graph with per-stage timing.

## PySpark syntax

```python
df = spark.read.parquet("data/orders/")
result = df.filter(df.amount > 100).groupBy("customer_id").sum("amount")
result.explain("formatted")   # logical and physical plan
```

`explain(True)` prints all plan stages; `explain("formatted")` prints a readable physical
plan.

## Commonly used code

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
big = orders.filter(orders.amount > 100)
totals = big.groupBy("customer_id").sum("amount")
totals.explain(True)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Reads orders; builds the first node of the logical plan. |
| 2 | Adds a filter node; no data moves yet. |
| 3 | Adds a grouping and sum, which requires an exchange. |
| 4 | Prints the analyzed, optimized and physical plans. |

## Sample input

```text
order_id,customer_id,amount
1,c1,120.0
2,c2,80.0
3,c1,45.0
```

## Expected output

```output
== Physical Plan ==
*(2) HashAggregate(keys=[customer_id], functions=[sum(amount)])
+- Exchange hashpartitioning(customer_id, 200)
   +- *(1) HashAggregate(keys=[customer_id], functions=[partial_sum(amount)])
      +- *(1) Filter (amount > 100)
         +- FileScan csv ...
```

The exact plan text varies by version and file layout, but the shape is the same: filter
first, partial aggregate, exchange, final aggregate.

## Common mistakes

- **Reading explain output as code order**: the physical plan is bottom-up.
- **Assuming every step is a stage**: narrow steps are pipelined together.
- **Ignoring Exchange nodes**: each one is a shuffle.
- **Re-running actions on an uncached DataFrame**: the DAG is rebuilt and executed again.
- **Blaming the DAG for skew**: the plan is fine; the data distribution is not.

## Performance tips

- Read plans before tuning; look for early filters and small exchanges.
- Avoid `select *` when only a few columns are needed.
- Push filters before joins whenever possible.
- Cache a DataFrame when several actions reuse the same DAG branch.
- Use the Spark UI to compare the planned stages with actual task times.
- On Databricks, open the Query Profile for the cell: it visualises the DAG and shows which
  stage/state operator took the time, without reading raw `explain()` text.

## Interview questions

1. What does DAG stand for, and why "acyclic"?
2. What is the difference between a logical and a physical plan?
3. What does Catalyst optimize?
4. How does lineage support fault tolerance?
5. What does an Exchange node mean in a plan?

## Practice exercises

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

Spark represents a job as a DAG, optimizes it with Catalyst, and executes the physical plan
in stages. The graph enables cross-step optimization, pipelining and lineage-based recovery.
Reading `explain()` output is the fastest way to see what Spark will actually do.

See also [Lazy Evaluation](lazy-evaluation.html) — for why nothing runs until an action asks for results.
