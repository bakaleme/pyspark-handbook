---
title: The Spark UI
summary: Use jobs, stages, tasks and SQL metrics to find skew, spills and wasted shuffles.
minutes: 15
level: Intermediate
tags: [spark, performance, spark-ui, monitoring, debugging]
---

## What is it?

The **Spark UI** is a web interface served by the driver, usually at `http://localhost:4040`. It shows jobs, stages, tasks, cached data, executors and SQL plans with real metrics.

## Example

A stage takes 25 minutes. In the Stages tab, 199 tasks finish in about 30 seconds while one task takes 24 minutes and reads 40 GB from the shuffle. That is skew; the fix is to broadcast the small side or salt the hot key.

## How it works

```diagram
{"name": "spark-architecture", "caption": "The driver hosts the Spark UI; it collects metrics from executors about jobs, stages and tasks.", "alt": "Driver with Spark UI connected to executors that report task metrics."}
```

The hierarchy:

```text
Application
└── Job          (one action, e.g. count() or write)
    └── Stage    (separated by shuffles)
        └── Task (one per partition)
```

| Tab | What to look for |
| --- | --- |
| Jobs | Duration, number of stages, failed jobs |
| Stages | Shuffle read/write, spill, input size, task duration distribution |
| Tasks | Per-task duration, records, shuffle size, GC time |
| Storage | Cached DataFrames, fraction in memory, size |
| Executors | Memory used, cores, failed tasks, GC time |
| SQL | The executed plan with per-node metrics |
| Environment | All configuration values |

Spark 4.3 adds a query statistics summary bar to the SQL tab (`SPARK-55876`). For finished applications, enable event logging and use the history server.

## Code

The input is 10,000 synthetic orders.

```python
from pyspark.sql import functions as F

print("UI:", spark.sparkContext.uiWebUrl)

spark.conf.set("spark.sql.shuffle.partitions", "8")

orders = spark.createDataFrame(
    [(i, i % 4, float(i)) for i in range(10000)],
    ["order_id", "country", "amount"],
)
orders.groupBy("country").agg(F.sum("amount")).count()
orders.cache()
orders.count()

# open the UI, then check:
# - Stages: shuffle read/write and spill
# - Storage: the cached orders
# - SQL: the aggregation plan with metrics
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3 | Prints the URL of the running UI. |
| 5 | Sets 8 shuffle partitions so the stage has a readable number of tasks. |
| 7-10 | Creates 10,000 synthetic orders. |
| 11 | Runs an aggregation; a new job and stage appear in the UI. |
| 12-13 | Marks orders for caching and materializes it; the Storage tab now shows it. |
| 15-18 | Lists the UI tabs to inspect for shuffle, spill, cache and SQL metrics. |

Expected output:

```output
UI: http://localhost:4040

Stages tab (illustrative):
stage 0  groupBy  8 tasks  shuffle read 120 KB  spill 0 B
stage 1  count    1 task

Storage tab:
orders  count()  MEMORY_AND_DISK  fraction cached 100%
```

## Common mistakes

- **Looking only at total job time**: open the stage and task level.
- **Comparing average task time**: the max task drives the stage.
- **Ignoring spill**: it means partitions do not fit in memory.
- **No event log in production**: the UI is gone when the app ends.

## Practice

```quiz
{
  "question": "One task in a stage takes 20x longer than the others. What is the most likely cause?",
  "options": ["Too many executors", "Data skew", "Missing cache", "Wrong file format"],
  "answer": 1,
  "explanation": "A single long task with a large shuffle read is the classic signature of a hot key."
}
```

```exercise
{
  "title": "Read stage metrics",
  "prompt": "Run a groupBy, open the Stages tab, and note shuffle read, spill and max task duration.",
  "starter": "orders.groupBy(\"country\").count().show()\n# open http://localhost:4040 and inspect",
  "solution": "orders.groupBy(\"country\").count().show()\n# Stages tab: compare shuffle read across tasks,\n# check spill > 0, and compare max vs median duration",
  "explanation": "These three numbers quickly separate skew, memory pressure and normal work."
}
```

## Summary

The Spark UI turns a slow job into evidence. Use Jobs to find the stage, Stages and Tasks to find skew and spill, Storage to check caching, and SQL to see per-operator metrics. Enable event logs so the data survives the application.

See also [Explain Plans](explain-plans.html).
