---
title: Jobs, Stages and Tasks
summary: Understand how one action becomes a job, split into stages at shuffles, and run as tasks per partition.
minutes: 14
level: Beginner
tags: [spark, architecture, jobs, stages, tasks]
---

## What is it?

Spark breaks work into three nested units. A **job** is created by one action such as `count()` or `write()`. A **stage** is a group of tasks that can run without moving data between machines, split at shuffle boundaries. A **task** is one unit of work on one partition.

## Example

A delivery company: an order is a job, a route leg is a stage, and a driver is a task. All drivers in a leg work in parallel, and the next leg waits until the sorting hub finishes.

## How it works

1. An action triggers a job.
2. Spark builds a DAG of stages from the plan.
3. Narrow transformations are pipelined into the same stage.
4. A wide transformation (shuffle) ends a stage and starts a new one.
5. Each stage runs one task per partition.

In the Spark UI, the **Jobs** tab shows jobs, **Stages** shows task counts and shuffle sizes, and **Tasks** shows per-partition details such as spill and duration.

## Code

Input: `data/orders.csv` with columns `order_id`, `status` and `amount`.

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
by_status = orders.groupBy("status").count()
by_status.write.mode("overwrite").parquet("out/status_counts")
by_status.show()
```

| Line | What it does |
| --- | --- |
| 1 | Reads orders; lazy, so no job starts yet. |
| 2 | Builds the grouping plan; still lazy. |
| 3 | The write action starts job 1: read, shuffle, aggregate, write. |
| 4 | The show action starts job 2 and prints the small result. |

Expected output:

```output
+--------+-----+
|  status|count|
+--------+-----+
| pending|    1|
|    paid|    3|
+--------+-----+
```

## Common mistakes

- **Assuming one action equals one stage.** A job can have many stages.
- **Counting tasks wrong.** Tasks equal partitions in that stage, not rows.
- **Ignoring skew.** One task can hold most of a stage's data.
- **Repeating actions on an uncached DataFrame.** Each action reruns the whole plan.

## Practice

```quiz
{
  "question": "What usually creates a new stage in a Spark job?",
  "options": ["Every filter", "A shuffle boundary", "Each column selected", "A cached DataFrame"],
  "answer": 1,
  "explanation": "Stages are split where data must be exchanged between partitions, such as groupBy or join."
}
```

```exercise
{
  "title": "Predict the stages",
  "prompt": "Explain the plan for a filter followed by groupBy and count, and find the Exchange node.",
  "starter": "df = spark.range(100)\nresult = df.filter(df.id > 10).groupBy((df.id % 2).alias(\"parity\")).count()\n# explain the plan",
  "solution": "df = spark.range(100)\nresult = df.filter(df.id > 10).groupBy((df.id % 2).alias(\"parity\")).count()\nresult.explain(True)",
  "explanation": "The filter is narrow and stays in the first stage. The Exchange for the groupBy starts a second stage, and count is an action that triggers the job."
}
```

## Summary

Actions create jobs. Jobs split into stages at shuffles, and stages run one task per partition. Reducing shuffle and skew makes stages smaller and more even.

See also [DAG Execution](dag-execution.html) — for how stages are ordered into an execution plan.
