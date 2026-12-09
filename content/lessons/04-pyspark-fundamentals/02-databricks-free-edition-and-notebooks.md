---
title: Databricks Free Edition and Notebooks
summary: Use modern Databricks Free Edition notebooks with serverless compute, Unity Catalog tables and Volumes instead of retired Community Edition habits.
minutes: 14
level: Beginner
tags: [databricks, notebooks, unity-catalog, serverless]
---

## What is it?

**Databricks Free Edition** is the current no-cost way to learn Spark in a browser. The older Databricks Community Edition was retired in 2025. Free Edition at `databricks.com/try-databricks` is its replacement.

Open a notebook and start coding. There is no cluster to create and no two-hour timeout.

1. Write Python cells or SQL cells.
2. Run them on **serverless compute**.
3. Read and write files in **Unity Catalog Volumes**.
4. Save tables with Unity Catalog names such as `workspace.default.orders`.

Databricks Runtime 19 runs Apache Spark 4.3.0. Delta Lake is the default table format.

## Why do we need it?

Old tutorials show a workflow that no longer exists. They tell you to start a personal cluster, wait for it, and upload files to `/FileStore/tables/`.

On serverless compute, that cluster will never start. The `/FileStore` folder and `dbutils.fs.mount` are deprecated and restricted.

Free Edition also matches how paid workspaces work in 2026. You learn the same Unity Catalog names and Volume paths from day one.

## A simple real-world example

You join a team that uses Databricks. A senior engineer asks you to explore yesterday's orders file:

- open a notebook (no cluster start, no waiting),
- read `/Volumes/workspace/default/raw/orders.csv`,
- filter paid orders of 100 or more,
- save the result as `workspace.default.paid_orders`.

The same code also runs on your laptop if you point it at a local temp folder.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Notebook cell</span><span class="flow-arrow">→</span><span class="flow-box">Serverless Spark 4.3</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Volume file</span></div>
  <div class="flow-row"><span class="flow-box">Volume file</span><span class="flow-arrow">→</span><span class="flow-box">Filter in Python</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">workspace.default.orders</span></div>
  <figcaption>Serverless compute runs the notebook; Unity Catalog owns the table names and the Volume paths.</figcaption>
</figure>

Three names matter on Free Edition:

- **Catalog, schema, table.** Names have three parts: `workspace.default.orders`. Older two-part names such as `my_db.orders` belong to the retired Hive metastore style.
- **Volumes.** Files live under `/Volumes/<catalog>/<schema>/<volume>/`, for example `/Volumes/workspace/default/raw/orders.csv`.
- **Serverless compute.** Databricks starts and scales compute for each run. You do not pick workers or memory.

Free Edition is for learning. It allows Python and SQL notebooks on serverless compute, with a daily fair-use quota. It does not offer custom clusters or external cloud buckets.

## PySpark syntax

Databricks notebooks use magic commands at the start of a cell:

```text
%md
# Orders exploration
```

```sql
-- %sql cell: this runs SQL, not Python
SELECT * FROM workspace.default.orders WHERE amount >= 100
```

```python
from pyspark.sql import functions as F

# Databricks only: display() renders an interactive table in the notebook.
# Portable code everywhere uses df.show() instead.
paid = df.filter(F.col("amount") >= 100)
paid.show()
```

Save a Unity Catalog table with a three-part name:

```python
paid.write.mode("overwrite").saveAsTable("workspace.default.paid_orders")
```

Read a file from a Volume:

```python
df = spark.read.option("header", True).csv("/Volumes/workspace/default/raw/orders.csv")
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
order_id | customer_id | amount | status
1        | 101         | 150.0  | paid
2        | 102         | 50.0   | pending
3        | 101         | 200.0  | paid
```

## Expected output

```output
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|       1|        101| 150.0|  paid|
|       3|        101| 200.0|  paid|
+--------+-----------+------+------+
```

## Common mistakes

- **Looking for Community Edition.** It was retired in 2025. Use Free Edition instead.
- **Creating a cluster first.** Serverless compute starts automatically. There is no cluster to create.
- **Using `/FileStore/tables/` paths.** Use Unity Catalog Volumes on Databricks.
- **Calling `dbutils.fs.mount`.** Mounts are deprecated and restricted on serverless compute.
- **Using two-part table names.** Unity Catalog names need three parts, such as `workspace.default.orders`.
- **Using `display()` in a local script.** `display()` exists only in Databricks notebooks. Use `show()`.

## Performance tips

- Serverless compute removes startup waiting, but the Free Edition daily quota is limited. Run small, filtered queries while learning.
- Filter and aggregate before `show()`. Printing a whole table wastes compute.
- Save tables as Delta by default on Databricks. Delta gives you history, time travel and better performance than raw CSV.
- Keep file paths in one variable. Swapping a temp path for a Volume path is then a one-line change.

## Interview questions

1. What replaced Databricks Community Edition, and what compute does it use?
2. What does the three-part name `workspace.default.orders` mean?
3. Where do files live on a modern Databricks workspace? Name one full path.
4. Why should you avoid `/FileStore/tables/` and `dbutils.fs.mount` today?
5. What is the difference between `display(df)` and `df.show()`?

## Practice exercises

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

Databricks Free Edition replaces retired Community Edition with serverless Spark 4.3.0 notebooks. Use three-part Unity Catalog names and Volume paths, not `/FileStore` or mounts. Keep code portable with `show()` and local temp paths, then swap in the Volume path on Databricks. Preferring a local machine first? Start with [Installation and setup](installation-and-setup.html), then come back here for the browser path.
