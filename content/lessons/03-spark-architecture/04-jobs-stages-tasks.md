---
title: Jobs, Stages and Tasks
summary: Understand how one action becomes a job, split into stages at shuffles, and run as tasks per partition.
minutes: 14
level: Beginner
tags: [spark, architecture, jobs, stages, tasks]
---

## What is it?

Spark breaks work into three nested units:

- A **job** is created by one action, such as `count()` or `write()`.
- A **stage** is a group of tasks that can run together without moving data between
  machines. Stages are split at shuffle boundaries.
- A **task** is one unit of work on one partition.

```text
action → job → stages → tasks (one per partition)
```

## Why do we need it?

The Spark UI and `explain()` speak in jobs, stages and tasks. If a job has 200 tiny tasks,
or one stage takes 90% of the time, this vocabulary tells you where to look. It also explains
why a shuffle is expensive: it forces a new stage and a barrier between them.

## A simple real-world example

A delivery company:

- an **order** is a job (deliver this batch),
- a **route leg** is a stage (everything before the sorting hub, then everything after),
- a **driver** is a task (one vehicle carrying one part).

All drivers in a leg work in parallel. The next leg cannot start until the hub finishes
sorting.

## How it works

1. An action triggers a job.
2. Spark builds a DAG of stages from the plan.
3. Narrow transformations are pipelined into the same stage.
4. A wide transformation (shuffle) ends a stage and starts a new one.
5. Each stage runs one task per partition.
6. The scheduler retries failed tasks on other executors.

```text
job (write)
 ├── stage 1: read → filter → map-side aggregate     (tasks = input partitions)
 │        └── shuffle
 └── stage 2: reduce-side aggregate → write          (tasks = shuffle partitions)
```

In the Spark UI, the **Jobs** tab shows jobs, **Stages** shows task counts and shuffle
sizes, and **Tasks** shows per-partition details such as spill and duration.

## PySpark syntax

```python
df = spark.read.parquet("data/orders/")
result = df.groupBy("status").count()
result.explain(True)          # shows Exchange = shuffle = stage boundary
result.write.mode("overwrite").parquet("out/status_counts")
```

## Commonly used code

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
by_status = orders.groupBy("status").count()
by_status.write.mode("overwrite").parquet("out/status_counts")
by_status.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Reads orders; lazy, so no job starts yet. |
| 2 | Builds the grouping plan; still lazy. |
| 3 | The write action starts job 1: read, shuffle, aggregate, write. |
| 4 | The show action starts job 2 and prints the small result. |

## Sample input

```text
order_id,status,amount
1,paid,120.0
2,paid,80.5
3,pending,45.0
4,paid,10.0
```

## Expected output

```output
+--------+-----+
|  status|count|
+--------+-----+
| pending|    1|
|    paid|    3|
+--------+-----+
```

## Common mistakes

- **Assuming one action equals one stage**: a job can have many stages.
- **Counting tasks wrong**: tasks equal partitions in that stage, not rows.
- **Ignoring skew**: one task can hold most of a stage's data.
- **Repeated actions on an uncached DataFrame**: each action reruns the whole plan.
- **Reading only the job duration**: check the slowest stage and task.

## Performance tips

- Cache a DataFrame reused across several actions.
- Reduce shuffle data with filters and early aggregation.
- Tune `spark.sql.shuffle.partitions` (or use AQE) so stage 2 has sensible task sizes.
- Watch for a stage with a few huge tasks: that is skew.
- Avoid many small actions in a loop; batch the work.

## Interview questions

1. What creates a job?
2. What creates a stage boundary?
3. How many tasks run in a stage?
4. Why can a job have more tasks than rows in a partition?
5. Where in the Spark UI would you diagnose a slow shuffle?

## Practice exercises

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

Actions create jobs. Jobs split into stages at shuffles, and stages run one task per
partition. This hierarchy is how Spark schedules and retries work, and it is the language of
the Spark UI. Reducing shuffle and skew is mostly about making stages smaller and more even.

See also [DAG Execution](dag-execution.html) — for how stages are ordered into an execution plan.
