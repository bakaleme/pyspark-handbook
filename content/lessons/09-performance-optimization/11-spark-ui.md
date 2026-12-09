---
title: The Spark UI
summary: Use jobs, stages, tasks and SQL metrics to find skew, spills and wasted shuffles.
minutes: 15
level: Intermediate
tags: [spark, performance, spark-ui, monitoring, debugging]
---

## What is it?

The **Spark UI** is a web interface served by the driver, usually at
`http://localhost:4040`. It shows jobs, stages, tasks, cached data, executors and SQL
plans with real metrics.

```text
http://<driver-host>:4040
```

If port 4040 is busy, Spark tries 4041, 4042 and so on.

## Why do we need it?

Logs tell you that a job failed. The UI tells you *where* time and memory went:

- Which stage is slow?
- Which task is the outlier?
- How much data was shuffled?
- How much spilled to disk?
- Was the cache used?

Without metrics you optimize by guessing.

## A simple real-world example

A stage takes 25 minutes. In the Stages tab, 199 tasks finish in about 30 seconds. One
task takes 24 minutes and reads 40 GB from the shuffle. That is skew. The fix is to
broadcast the small side or salt the hot key.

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

Tabs:

| Tab | What to look for |
| --- | --- |
| Jobs | Duration, number of stages, failed jobs |
| Stages | Shuffle read/write, spill, input size, task duration distribution |
| Tasks | Per-task duration, records, shuffle size, GC time |
| Storage | Cached DataFrames, fraction in memory, size |
| Executors | Memory used, cores, failed tasks, GC time |
| SQL | The executed plan with per-node metrics |
| Environment | All configuration values |

Spark 4.3 adds a query statistics summary bar to the SQL tab (`SPARK-55876`).
On Databricks serverless notebooks, use Query Profile instead: the classic
port 4040 Spark UI is not directly exposed there.

## PySpark syntax

```python
spark.sparkContext.uiWebUrl

spark.conf.set("spark.ui.port", "4040")
spark.conf.set("spark.eventLog.enabled", "true")
spark.conf.set("spark.eventLog.dir", "hdfs:///spark-events")
```

For finished applications, a **history server** reads the event logs.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 3 | Prints the URL of the running UI. |
| 5 | Sets 8 shuffle partitions so the stage has a readable number of tasks. |
| 11 | Runs an aggregation; a new job and stage appear in the UI. |
| 12 | Marks orders for caching. |
| 13 | Materializes the cache; the Storage tab now shows it. |

## Sample input

```text
10,000 synthetic orders
country: 0..3
amount: 0.0..9999.0
```

## Expected output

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
- **Ignoring GC time**: it can dominate a task.
- **No event log in production**: the UI is gone when the app ends.
- **Optimizing a stage that is not the bottleneck**: find the longest stage first.

## Performance tips

- Sort tasks by duration and shuffle read in the Stages tab.
- Check shuffle write on the map side and shuffle read on the reduce side.
- Watch for a single task with huge input: skew.
- Use the SQL tab to see which operator spilled.
- Enable event logging and a history server for post-mortem analysis.
- Compare the same job before and after a change, not two different jobs.

## Interview questions

1. What is the difference between a job, a stage and a task?
2. Which tab shows skew, and what does it look like?
3. What does shuffle spill indicate?
4. How do you inspect a finished application?
5. Where would you look if a stage has 200 tasks but only one is slow?

## Practice exercises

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

The Spark UI turns a slow job into evidence. Use Jobs to find the stage, Stages and
Tasks to find skew and spill, Storage to check caching, and SQL to see per-operator
metrics. Enable event logs so the data survives the application.

See also [Explain Plans](explain-plans.html) — for reading a text plan before opening the UI.
