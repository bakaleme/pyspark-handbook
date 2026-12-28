---
title: Databricks Free Edition and Notebooks
summary: Use modern Databricks Free Edition notebooks with serverless compute, Unity Catalog tables and Volumes instead of retired Community Edition habits.
minutes: 14
level: Beginner
tags: [databricks, notebooks, unity-catalog, serverless]
---

## What is it?

**Databricks Free Edition** is the current no-cost way to learn Spark in a browser, replacing the retired Community Edition in 2025. Notebooks run on serverless compute and read files from Unity Catalog Volumes.

## Example

A senior engineer asks you to explore yesterday's orders file in a Databricks notebook. Read `/Volumes/workspace/default/raw/orders.csv`, filter paid orders of 100 or more, and save the result as `workspace.default.paid_orders`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Notebook cell</span><span class="flow-arrow">→</span><span class="flow-box">Serverless Spark 4.3</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Volume file</span></div>
  <div class="flow-row"><span class="flow-box">Volume file</span><span class="flow-arrow">→</span><span class="flow-box">Filter in Python</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">workspace.default.orders</span></div>
  <figcaption>Serverless compute runs the notebook; Unity Catalog owns the table names and the Volume paths.</figcaption>
</figure>

- **Catalog, schema, table.** Unity Catalog names have three parts: `workspace.default.orders`. Two-part Hive-style names are retired.
- **Volumes.** Files live under `/Volumes/<catalog>/<schema>/<volume>/`, for example `/Volumes/workspace/default/raw/orders.csv`.
- **Serverless compute.** Databricks starts and scales compute for each run; you do not create clusters or pick workers.

Databricks Runtime 19 runs Apache Spark 4.3.0, with Delta Lake as the default table format. Free Edition is for learning, with a daily fair-use quota and no custom clusters or external cloud buckets.

## Code

This code runs locally with a temp folder. On Databricks, swap the temp path for the Volume path in the comment.

```python
import os
import tempfile

from pyspark.sql import functions as F

# Locally this is a temp folder. On Databricks use the Volume path
# /Volumes/workspace/default/raw/orders.csv instead of this temp path.
tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "orders.csv")

orders = spark.createDataFrame(
    [(1, 101, 150.0, "paid"), (2, 102, 50.0, "pending"), (3, 101, 200.0, "paid")],
    ["order_id", "customer_id", "amount", "status"],
)
orders.write.mode("overwrite").option("header", True).csv(path)

loaded = spark.read.option("header", True).option("inferSchema", True).csv(path)
loaded.filter(F.col("amount") >= 100).orderBy("order_id").show()
# Databricks notebooks: display(loaded) shows an interactive table.
# Portable scripts everywhere: loaded.show() above always works.
```

| Line | What it does |
| --- | --- |
| 1 | Imports `os` to build file paths. |
| 2 | Imports `tempfile` to create a local folder. |
| 4 | Imports Spark functions with the short `F` alias. |
| 6 | Comments that the local path is temporary. |
| 7 | Comments the Databricks Volume path to use instead. |
| 8 | Creates a fresh local temp folder for this run. |
| 9 | Builds the local CSV path inside that folder. |
| 11 | Starts building the `orders` DataFrame. |
| 12 | Defines three order rows as Python tuples. |
| 13 | Names the four columns of the DataFrame. |
| 14 | Ends the DataFrame creation call. |
| 15 | Writes the DataFrame as a CSV file with a header row. |
| 17 | Reads the CSV back, inferring numeric columns. |
| 18 | Keeps orders of 100 or more, sorts, and prints them. |
| 19 | Comments the Databricks-only `display()` alternative. |
| 20 | Comments that `show()` is the portable choice. |

Expected output:

```output
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|       1|        101| 150.0|  paid|
|       3|        101| 200.0|  paid|
+--------+-----------+------+------+
```

## Common mistakes

- **Looking for Community Edition.** It was retired in 2025; use Free Edition instead.
- **Creating a cluster first.** Serverless compute starts automatically.
- **Using `/FileStore/tables/` or `dbutils.fs.mount`.** Both are deprecated on modern Databricks; use Unity Catalog Volumes.
- **Using two-part table names or `display()` in a local script.** Names need three parts, and `display()` exists only in notebooks.

## Practice

```quiz
{
  "question": "Which path is correct on Databricks Free Edition?",
  "options": ["/FileStore/tables/orders.csv", "/Volumes/workspace/default/raw/orders.csv", "dbfs:/FileStore/orders.csv", "/tmp/orders.csv"],
  "answer": 1,
  "explanation": "/Volumes/<catalog>/<schema>/<volume>/ is the Unity Catalog Volume path. /FileStore is legacy DBFS and is deprecated on serverless compute."
}
```

```exercise
{
  "title": "Filter orders from a Volume-style path",
  "prompt": "Read orders.csv from a temp folder (your local stand-in for /Volumes/workspace/default/raw/orders.csv), keep rows with amount >= 100, sort by order_id, and show the result.",
  "starter": "loaded = spark.read.option(\"header\", True).option(\"inferSchema\", True).csv(path)\n# filter and show here",
  "solution": "loaded = spark.read.option(\"header\", True).option(\"inferSchema\", True).csv(path)\nloaded.filter(F.col(\"amount\") >= 100).orderBy(\"order_id\").show()",
  "explanation": "inferSchema makes amount numeric. filter() keeps large orders and show() prints them in a portable way."
}
```

## Summary

Databricks Free Edition replaces retired Community Edition with serverless Spark 4.3.0 notebooks. Use three-part Unity Catalog names and Volume paths, not `/FileStore` or mounts, and keep code portable with `show()` and a swappable path variable. Preferring a local machine first? Start with [Installation and setup](installation-and-setup.html), then come back here for the browser path.
