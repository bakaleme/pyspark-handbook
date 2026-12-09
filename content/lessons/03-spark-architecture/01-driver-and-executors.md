---
title: Driver and Executors
summary: Learn which part of Spark runs your code, which part runs the tasks, and where results travel.
minutes: 13
level: Beginner
tags: [spark, architecture, driver, executors]
video: spark-architecture
videoCaption: "Animated: the driver plans, executors run tasks, results return to the driver."
chapters:
  - { time: 0, label: "Your code runs on the driver" }
  - { time: 5, label: "The driver plans and coordinates the whole job" }
  - { time: 12, label: "Executors are worker processes that run tasks" }
  - { time: 18, label: "The driver sends tasks out to each executor" }
  - { time: 26, label: "Executors process their partitions in parallel" }
  - { time: 34, label: "Finished tasks send results back to the driver" }
  - { time: 40, label: "One driver coordinates; many executors do th…" }
---

## What is it?

A Spark application has two main pieces:

- The **driver** runs your main program. It creates the SparkSession, builds the plan and
  schedules work.
- **Executors** are processes on worker nodes. They run tasks, hold cached data and report
  results back.

```text
driver: your code + scheduler
executors: task runners + cached data
```

## Why do we need it?

Knowing where code runs explains many errors. A Python error in a UDF appears in an
executor, not the driver. `collect()` pulls results into driver memory. Cached data lives
on executors. When something is slow or out of memory, this split tells you where to look.

## A simple real-world example

Think of a kitchen:

- the **driver** is the head chef who reads orders and plans the work,
- **executors** are cooks who prepare dishes in parallel,
- the **cluster manager** is the restaurant owner who allocates stations.

The chef does not cook every dish, and the cooks do not decide the menu.

## How it works

1. You run `spark-submit` or start a notebook.
2. The driver starts and creates the SparkSession.
3. It asks the cluster manager for executors.
4. The driver splits a job into stages and tasks.
5. Executors run tasks and send status and results back.
6. Actions such as `collect()` bring results to the driver.

```diagram
{"name": "spark-architecture", "caption": "The driver plans and schedules; executors run tasks and hold data; the cluster manager allocates resources.", "alt": "Spark driver, cluster manager and executors"}
```

In `local` mode, the driver and executor run in the same JVM. That is convenient for
learning but does not show the true network split.

## PySpark syntax

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.master("local[2]").appName("driver-executors").getOrCreate()
print(spark.sparkContext.master)
df = spark.range(100)
print(df.count())
```

## Commonly used code

```python
from pyspark.sql import SparkSession
spark = SparkSession.builder.master("local[2]").appName("driver-executors").getOrCreate()
print(spark.sparkContext.master)
df = spark.range(100)
print(df.count())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the session builder. |
| 2 | Creates a session with two local worker threads. |
| 3 | Prints the master URL, showing where the app runs. |
| 4 | Creates a DataFrame with 100 rows. |
| 5 | Counts the rows; the driver schedules tasks and receives the total. |

## Sample input

```text
master = local[2]
rows = 100
```

## Expected output

```output
local[2]
100
```

## Common mistakes

- **Collecting large data**: the driver has less memory than the cluster.
- **Importing cluster-only modules on the driver**: every executor needs the dependency
  too.
- **Printing inside a transformation**: executor output goes to worker logs, not your
  notebook.
- **Assuming local mode behaves like a cluster**: there is no real network boundary.
- **Caching without executors in mind**: cached partitions live in executor memory.

## Performance tips

- Keep driver-side work small: no giant lists or loops over collected rows.
- Use `df.show()` or `take()` to inspect a few rows instead of `collect()`.
- Broadcast small lookup tables instead of shipping them with every task.
- Watch executor memory in the Spark UI when you see spills or OOM errors.
- Give executors enough cores but avoid oversubscription.

## Interview questions

1. What runs on the driver versus an executor?
2. Where does `collect()` put the result?
3. What happens in `local[*]` mode?
4. Where would you look for an error raised inside a UDF?
5. Why does executor memory matter for caching?

## Practice exercises

```quiz
{
  "question": "Where does collect() bring the results?",
  "options": ["To the executors", "To the driver", "To the cluster manager", "To disk only"],
  "answer": 1,
  "explanation": "collect() gathers all rows into the driver process, which is why it is dangerous on large data."
}
```

```exercise
{
  "title": "Inspect the local setup",
  "prompt": "Create a local session with 4 threads, print the master and default parallelism, and count a range of 1000.",
  "starter": "from pyspark.sql import SparkSession\nspark = SparkSession.builder.master(\"local[4]\").getOrCreate()\n# print master and parallelism, then count",
  "solution": "from pyspark.sql import SparkSession\nspark = SparkSession.builder.master(\"local[4]\").getOrCreate()\nprint(spark.sparkContext.master)\nprint(spark.sparkContext.defaultParallelism)\nprint(spark.range(1000).count())",
  "explanation": "defaultParallelism reflects the available slots (4 here), and count() returns 1000."
}
```

## Summary

The driver runs your program and schedules work. Executors run tasks and hold cached data.
The cluster manager allocates resources. This split explains where errors appear, where
results go and where memory limits bite.

See also [SparkSession](sparksession.html) — for the session the driver creates and hands work through.
