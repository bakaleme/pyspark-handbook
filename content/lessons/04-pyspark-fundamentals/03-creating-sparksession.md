---
title: Creating a SparkSession
summary: Build, configure and reuse the entry point for every DataFrame operation.
minutes: 11
level: Beginner
tags: [pyspark, sparksession, configuration]
---

## What is it?

A **SparkSession** is the entry point to Spark's DataFrame and SQL APIs. It holds:

- the connection to the Spark cluster (through a `SparkContext`),
- configuration settings,
- a catalog of tables, databases and functions.

You create it once, usually with `SparkSession.builder`, and pass it around your program.

## Why do we need it?

Every DataFrame operation goes through a session. `spark.read.csv(...)`, `spark.createDataFrame(...)` and `spark.sql(...)` all need one. The session also carries important settings, such as how many partitions a shuffle uses. Creating it correctly at the start avoids surprises later.

## A simple real-world example

An orders pipeline runs every night. It needs:

- a name, so the team can find the job in logs,
- a fixed number of shuffle partitions, so test runs are predictable,
- a quiet log level, so the output is readable.

All three are session-level settings.

## How it works

```diagram
{"name": "spark-architecture", "caption": "The SparkSession sits in the driver and talks to executors through the SparkContext.", "alt": "Driver contains SparkSession and SparkContext; executors run tasks"}
```

`SparkSession.builder` collects settings, then `getOrCreate()` does the real work:

1. If a session already exists in this JVM, return it.
2. Otherwise, start a JVM, create a `SparkContext`, and attach a session.


Settings applied before `getOrCreate()` are read at startup. Some SQL settings can still be changed later with `spark.conf.set(...)`.

## PySpark syntax

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder
    .appName("app-name")
    .master("local[*]")
    .config("spark.sql.shuffle.partitions", "8")
    .getOrCreate()
)
```

Useful session methods:

```python
spark.version                     # Spark version string
spark.sparkContext.master         # cluster URL
spark.conf.get("key")             # read a setting
spark.conf.set("key", "value")     # change a SQL setting at runtime
spark.stop()                      # shut everything down
```

## Commonly used code

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder
    .appName("orders-pipeline")
    .master("local[2]")
    .config("spark.sql.shuffle.partitions", "8")
    .config("spark.ui.enabled", "false")
    .getOrCreate()
)
spark.sparkContext.setLogLevel("ERROR")
print("App:", spark.sparkContext.appName)
print("Master:", spark.sparkContext.master)
print("Shuffle partitions:", spark.conf.get("spark.sql.shuffle.partitions"))
print("Version:", spark.version)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports `SparkSession`. |
| 3 | Opens a multi-line expression. |
| 4 | Starts building a session. |
| 5 | Sets the application name shown in logs and the UI. |
| 6 | Uses local mode with exactly two cores. |
| 7 | Sets the default number of shuffle partitions. |
| 8 | Disables the Spark web UI for a faster local start. |
| 9 | Creates the session, or returns the existing one. |
| 10 | Closes the expression. |
| 11 | Reduces log noise to errors only. |
| 12 | Prints the application name. |
| 13 | Prints the master URL. |
| 14 | Reads back the shuffle setting. |
| 15 | Prints the Spark version. |

## Sample input

```text
app name          = orders-pipeline
master            = local[2]
shuffle partitions = 8
```

## Expected output

```output
App: orders-pipeline
Master: local[2]
Shuffle partitions: 8
Version: 4.3.0
```

## Common mistakes

- **Creating a session inside a loop or a function that runs per row.** Build once and pass `spark` as an argument.
- **Calling `.master()` after `getOrCreate()`.** Builder settings must come before it.
- **Expecting `spark.newSession()` to start a new JVM.** It creates a new SQL context sharing the same SparkContext.
- **Using `spark.stop()` too early**, then reusing the variable. You get "SparkContext has been stopped".
- **Setting an unknown config key.** Spark usually ignores it silently; check `spark.conf.get`.

## Performance tips

- Set `spark.sql.shuffle.partitions` to match your data size. The default is often too high for small local tests and too low for large jobs.
- Enable Adaptive Query Execution (AQE) on Spark 4.x, where it is on by default: `spark.conf.get("spark.sql.adaptive.enabled")`.
- Disable the UI in automated tests: `spark.ui.enabled=false`.
- Reuse the session across tests with a shared fixture.

## Interview questions

1. What is the difference between `SparkSession` and `SparkContext`?
2. What does `getOrCreate()` do?
3. How can you change a configuration after the session starts?
4. What does `local[2]` mean?
5. Why is creating many sessions in one application a bad idea?

## Practice exercises

```quiz
{
  "question": "Which call returns an existing SparkSession or creates a new one?",
  "options": ["SparkSession.builder.master()", "SparkSession.builder.getOrCreate()", "spark.newSession()", "spark.stop()"],
  "answer": 1,
  "explanation": "getOrCreate() is the final builder call: it reuses the session in the JVM if one exists, otherwise it creates one."
}
```

```exercise
{
  "title": "Configure a test session",
  "prompt": "Create a session named \"test-app\" using one local core and four shuffle partitions. Print the master URL.",
  "starter": "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    # configure here\n    .getOrCreate()\n)\n",
  "solution": "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    .appName(\"test-app\")\n    .master(\"local[1]\")\n    .config(\"spark.sql.shuffle.partitions\", \"4\")\n    .getOrCreate()\n)\nprint(spark.sparkContext.master)",
  "explanation": "Builder methods chain before getOrCreate(). The master URL is read from the underlying SparkContext."
}
```

## Summary

The SparkSession is the object everything else hangs from. Build it once with a name, a master URL and the settings you need, then reuse it. Most runtime tuning is a matter of reading or changing its configuration.

See also [SparkSession](../03-spark-architecture/sparksession.html) — for what a session coordinates behind the scenes.
