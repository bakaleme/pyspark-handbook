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

A Spark application has two main pieces. The **driver** runs your program, builds the plan and schedules work. **Executors** are processes on worker nodes that run tasks and hold cached data.

## Example

A Python error inside a UDF appears in an executor, not in your notebook. `collect()` pulls results into driver memory. Knowing this split tells you where to look when something is slow or runs out of memory.

## How it works

```diagram
{"name": "spark-architecture", "caption": "The driver plans and schedules; executors run tasks and hold data; the cluster manager allocates resources.", "alt": "Spark driver, cluster manager and executors"}
```

1. You start a job with `spark-submit` or a notebook.
2. The driver creates the SparkSession and asks the cluster manager for executors.
3. The driver splits a job into stages and tasks.
4. Executors run tasks and send status and results back.
5. Actions such as `collect()` bring results to the driver.

In `local` mode, the driver and executor run in the same JVM. That is convenient for learning but hides the network split.

## Code

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.master("local[2]").appName("driver-executors").getOrCreate()
print(spark.sparkContext.master)
df = spark.range(100)
print(df.count())
```

| Line | What it does |
| --- | --- |
| 1 | Imports the session builder. |
| 3 | Creates a session with two local worker threads. |
| 4 | Prints the master URL, showing where the app runs. |
| 5 | Creates a DataFrame with 100 rows. |
| 6 | Counts the rows; the driver schedules tasks and receives the total. |

Expected output:

```output
local[2]
100
```

## Common mistakes

- **Collecting large data.** The driver has less memory than the cluster.
- **Printing inside a transformation.** Executor output goes to worker logs, not your notebook.
- **Assuming local mode behaves like a cluster.** There is no real network boundary.
- **Caching without executors in mind.** Cached partitions live in executor memory.

## Practice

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

The driver runs your program and schedules work. Executors run tasks and hold cached data. This split explains where errors appear, where results go and where memory limits bite.

See also [SparkSession](sparksession.html) — for the session the driver creates and hands work through.
