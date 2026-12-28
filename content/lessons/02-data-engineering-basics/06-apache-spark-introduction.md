---
title: Apache Spark Introduction
summary: Meet the unified distributed engine for batch, streaming, SQL and machine learning.
minutes: 12
level: Beginner
tags: [spark, architecture, big-data]
video: spark-architecture
videoCaption: "The driver plans, executors run tasks, results return to the driver."
chapters:
  - { time: 0, label: "A Spark application has one driver and many…" }
  - { time: 6, label: "The driver builds the execution plan from yo…" }
  - { time: 12, label: "A cluster manager gives the driver executors…" }
  - { time: 18, label: "The driver splits the plan into tasks and se…" }
  - { time: 25, label: "Each executor runs tasks on its own partitio…" }
  - { time: 32, label: "Executors can cache data in memory to avoid…" }
  - { time: 38, label: "When you call an action, results travel back…" }
---

## What is it?

**Apache Spark** is an open-source engine for processing large data across a cluster. It supports batch jobs, streaming, SQL, machine learning and graph processing with one programming model.

## Example

A telecom company stores billions of call records. Analysts use Spark SQL for reports, engineers use DataFrames to clean data, and a streaming job watches for dropped calls, all on one engine.

## How it works

- A **driver** runs your code and builds the plan.
- A **cluster manager** (or a serverless platform such as Databricks) allocates resources.
- **Executors** run tasks and store cached data.

```diagram
{"name": "spark-architecture", "caption": "The driver talks to the cluster manager, which launches executors that run the tasks.", "alt": "Spark driver, cluster manager and executors"}
```

- **DataFrame** is a table with a schema and the standard API in Spark 4.3. **Spark SQL** shares the **Catalyst** optimizer, which rewrites DataFrame and SQL plans before execution.
- **Structured Streaming** includes Spark 4.3 Stateful Real-Time Mode, **Spark Declarative Pipelines** covers pipeline definitions, and the legacy **RDD** API is the low-level distributed collection.

## Code

The input is a range of numbers from 0 to 999,999.

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("intro").getOrCreate()
df = spark.range(1_000_000)
print(df.count())
print(df.filter(df.id % 2 == 0).count())
```

| Line | What it does |
| --- | --- |
| 1 | Imports the entry point for a Spark application. |
| 3 | Builds or reuses a SparkSession named `intro`. |
| 4 | Creates a DataFrame with one million rows. |
| 5 | Counts all rows; this triggers a job. |
| 6 | Counts even ids; another job, with a filter. |

Expected output:

```output
1000000
500000
```

## Common mistakes

- **Creating multiple sessions**: use `getOrCreate()` and reuse `spark`.
- **Collecting huge DataFrames**: results come back to driver memory.
- **Expecting immediate execution**: transformations are lazy until an action runs.
- **Using Python UDFs for everything**: built-in functions are much faster.

## Practice

```quiz
{
  "question": "Which component runs your main program and builds the execution plan?",
  "options": ["Executor", "Driver", "Worker node", "Cluster manager"],
  "answer": 1,
  "explanation": "The driver runs the application, creates the SparkSession and schedules work. Executors run the tasks."
}
```

```exercise
{
  "title": "Count multiples of three",
  "prompt": "Create a DataFrame with numbers 1 to 1000 and count the multiples of 3.",
  "starter": "df = spark.range(1, 1001)\n# filter and count",
  "solution": "df = spark.range(1, 1001)\nmultiples = df.filter(df.id % 3 == 0)\nprint(multiples.count())",
  "explanation": "range(1, 1001) stops before 1001, and the modulo filter keeps 333 multiples of three."
}
```

## Summary

Apache Spark is a unified distributed engine for batch, streaming, SQL and ML. The driver plans, the cluster manager allocates resources, and executors run tasks; DataFrames and Catalyst make it approachable while the Spark UI keeps it debuggable.

See also [SparkSession](../03-spark-architecture/sparksession.html) — for the session object every Spark job starts from.
