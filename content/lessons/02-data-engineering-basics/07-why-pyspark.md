---
title: Why PySpark?
summary: See why Python plus Spark is the most common combination for data engineering and analytics.
minutes: 12
level: Beginner
tags: [pyspark, python, spark]
---

## What is it?

**PySpark** is Python's API for Apache Spark. You write Python, and Spark runs the work on a
cluster.

```python
from pyspark.sql import SparkSession, functions as F

df = spark.read.csv("data/sales.csv", header=True, inferSchema=True)
df.groupBy("city").agg(F.sum("amount")).show()
```

## Why do we need it?

Python is the language of data teams: pandas, scikit-learn, notebooks and Airflow all speak
it. Spark is the engine that scales beyond one machine. PySpark lets the same person explore
a small sample locally and run the same logic on terabytes, without switching to Scala or
Java.

## A simple real-world example

A data analyst prototypes a sales report with pandas on a laptop. The production data is
500 GB. They keep the familiar DataFrame style but switch to PySpark, and the job runs on
the cluster with minimal changes to the logic.

## How it works

PySpark talks to the Spark engine in two ways:

- **Classic mode (Py4J)**: your Python process runs alongside a local driver JVM and calls it through Py4J.
- **Spark Connect (gRPC)**: your lightweight Python client sends DataFrame plans over gRPC to a remote Spark server — this is how modern **Databricks Free Edition** serverless notebooks and Databricks Connect work.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Python code</span><span class="flow-arrow">→ Py4J / Spark Connect →</span><span class="flow-box flow-box-accent">Spark Engine (Catalyst)</span><span class="flow-arrow">→</span><span class="flow-box">executors</span></div>
  <figcaption>Built-in DataFrame operations stay inside the engine. Row-by-row Python UDFs move data to Python, which adds overhead.</figcaption>
</figure>

PySpark 4.3 gives you the DataFrame API, Spark SQL, Structured Streaming (including Real-Time Mode), Spark Declarative Pipelines, MLlib, and (in classic mode only) the older RDD API. Note that Spark 4.3 requires **Python 3.11–3.14** (Python 3.10 support was dropped).

## PySpark syntax

The same idea in pandas and PySpark:

```python
# pandas: one machine
pdf.groupby("city")["amount"].sum()

# PySpark: distributed
df.groupBy("city").agg(F.sum("amount"))
```

## Commonly used code

```python
from pyspark.sql import functions as F

df = spark.read.csv("data/sales.csv", header=True, inferSchema=True)
result = (df.filter(F.col("amount") > 0)
            .groupBy("city")
            .agg(F.sum("amount").alias("revenue"))
            .orderBy(F.desc("revenue")))
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the column functions. |
| 2 | Blank line between import and code. |
| 3 | Reads the sales CSV with headers and inferred types. |
| 4 | Starts from the DataFrame and keeps positive amounts. |
| 5 | Groups the remaining rows by city. |
| 6 | Sums amount per city and names the result `revenue`. |
| 7 | Sorts cities by revenue, highest first. |
| 8 | Prints the table. |

## Sample input

```text
order_id,city,amount
1,Paris,120.0
2,Lyon,80.0
3,Paris,45.0
4,Lyon,-10.0
```

## Expected output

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
- **Installing a mismatched Python version**: the driver Python and cluster Python should
  match.
- **Forgetting Spark is lazy**: nothing runs until an action such as `show()` or `count()`.

## Performance tips

- Prefer `pyspark.sql.functions` over UDFs.
- Use `F.arrow_udf` (zero-pandas PyArrow) or `@pandas_udf` when a UDF is unavoidable.
- Filter and select before joins and aggregations.
- Cache only reused DataFrames.
- Profile in the Spark UI, not by guessing.

## Interview questions

1. What is PySpark?
2. How does the Python driver communicate with the JVM?
3. When is a Python UDF a bad choice?
4. Which Spark features are available from Python?
5. What is the difference between a pandas DataFrame and a Spark DataFrame?

## Practice exercises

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

PySpark brings Spark's scale to Python. Your Python driver builds DataFrame operations that
run in the JVM, so you get distributed execution without leaving the Python ecosystem.
Stick to built-in functions, filter early, and use UDFs only when necessary.

See also [Creating a SparkSession](../04-pyspark-fundamentals/creating-sparksession.html) — for creating your first session and checking it works.
