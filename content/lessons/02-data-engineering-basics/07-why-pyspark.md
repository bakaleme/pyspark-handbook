---
title: Why PySpark?
summary: See why Python plus Spark is the most common combination for data engineering and analytics.
minutes: 12
level: Beginner
tags: [pyspark, python, spark]
---

## What is it?

**PySpark** is Python's API for Apache Spark. You write Python, and Spark runs the work on a cluster.

## Example

A data analyst prototypes a sales report with pandas on a laptop. The production data is 500 GB, so they switch to PySpark and the same DataFrame style runs on the cluster.

## How it works

- **Classic mode (Py4J)**: your Python process runs alongside a driver JVM and calls it through Py4J.
- **Spark Connect (gRPC)**: a lightweight Python client sends DataFrame plans over gRPC to a remote Spark server. Databricks Free Edition serverless notebooks and Databricks Connect use this.
- Built-in DataFrame operations stay inside the Spark engine. Row-by-row Python UDFs move data to Python and add overhead.
- PySpark 4.3 provides the DataFrame API, Spark SQL, Structured Streaming (including Real-Time Mode), Spark Declarative Pipelines and MLlib, plus the legacy RDD API in classic mode only. Spark 4.3 requires Python 3.11–3.14.

## Code

The input is a CSV of sales with `order_id`, `city` and `amount`, including one negative amount. Keep positive amounts and show revenue per city, highest first.

```python
from pyspark.sql import functions as F

df = spark.read.csv("data/sales.csv", header=True, inferSchema=True)
result = (df.filter(F.col("amount") > 0)
            .groupBy("city")
            .agg(F.sum("amount").alias("revenue"))
            .orderBy(F.desc("revenue")))
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the column functions. |
| 3 | Reads the sales CSV with headers and inferred types. |
| 4-7 | Keeps positive amounts, groups by city, sums into `revenue`, and sorts highest first. |
| 8 | Shows the table, which runs the job. |

Expected output:

```output
+-----+-------+
| city|revenue|
+-----+-------+
|Paris|  165.0|
| Lyon|   80.0|
+-----+-------+
```

## Common mistakes

- **Using pandas functions on Spark DataFrames**: they are different objects.
- **Collecting before aggregating**: pull only the small result, not the raw data.
- **Overusing Python UDFs**: they serialize every row between the JVM and Python.
- **Forgetting Spark is lazy**: nothing runs until an action such as `show()` or `count()`.

## Practice

```quiz
{
  "question": "Why can a Python UDF be slower than a built-in Spark function?",
  "options": ["Python is always slower", "Each row is serialized between the JVM and Python", "UDFs cannot use executors", "UDFs disable the cluster"],
  "answer": 1,
  "explanation": "A Python UDF moves row data from the JVM to a Python worker and back, which adds serialization overhead per row."
}
```

```exercise
{
  "title": "Revenue by status",
  "prompt": "Read the orders CSV and compute total amount per status, sorted from highest to lowest.",
  "starter": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# group, sum, sort",
  "solution": "from pyspark.sql import functions as F\norders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\nresult = (orders.groupBy(\"status\")\n                .agg(F.sum(\"amount\").alias(\"revenue\"))\n                .orderBy(F.desc(\"revenue\")))\nresult.show()",
  "explanation": "groupBy creates one row per status, agg sums the amounts, and orderBy sorts the small result."
}
```

## Summary

PySpark brings Spark's scale to Python: your driver builds DataFrame operations that run in the JVM. Stick to built-in functions, filter early, and use UDFs only when necessary.

See also [Creating a SparkSession](../04-pyspark-fundamentals/creating-sparksession.html) — for creating your first session and checking it works.
