---
title: Managed vs External Tables
summary: "Managed tables let Spark delete the data with the table; external tables keep your files when the table is dropped."
minutes: 15
level: Intermediate
tags: [spark, tables, unity-catalog, delta-lake]
video: managed-vs-external
videoCaption: "Two tables, two owners of the files"
chapters:
  - { time: 0, label: "Two tables, two owners of the files" }
  - { time: 4, label: "Managed" }
  - { time: 10, label: "External" }
  - { time: 16, label: "Write rows to both storage boxes" }
  - { time: 23, label: "DROP TABLE runs on both sides" }
  - { time: 29, label: "Managed" }
  - { time: 35, label: "External" }
  - { time: 41, label: "Choose external when you must keep the files" }
---

## What is it?

A **table** is a name plus metadata. The metadata says the columns, the format and where the files are.

- A **managed table** is owned by Spark or Unity Catalog. It owns the metadata and the data files.
- An **external table** is owned by you. The catalog stores only the metadata. You choose the storage path.

Drop a managed table and both metadata and files go. Drop an external table and only the metadata goes. Your files stay on disk.

## Why do we need it?

Dropping the wrong table can delete production data. This is true for managed tables in Unity Catalog, where the platform also runs auto-optimization and predictive optimization for you.

External tables protect files you did not create. Another system may own the same Parquet or Delta files. You register them in the catalog to query them, without giving Spark delete rights over them.

## A simple real-world example

Your team keeps raw files in cloud storage. Another team owns that folder.

- Register the folder as an external table to query it safely.
- Write a cleaned snapshot as a managed Delta table for fast reads.

If someone drops the external table by mistake, the raw files survive. You can register them again.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Managed: DROP TABLE</span><span class="flow-arrow">→</span><span class="flow-box">Metadata deleted</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Files deleted</span></div>
  <div class="flow-row"><span class="flow-box">External: DROP TABLE</span><span class="flow-arrow">→</span><span class="flow-box">Metadata deleted</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Files stay</span></div>
  <figcaption>Managed tables delete data with the metadata. External tables delete only the metadata.</figcaption>
</figure>

Format files also carry their own metadata:

- **Parquet** stores schema and statistics in a footer inside each file. There is no table-level history.
- **Delta Lake** stores a transaction log in `_delta_log`. Each commit is a version. This enables time travel.
- **Apache Iceberg** stores snapshots and manifests as table metadata. Each snapshot is a version.

Spark 4.3 SQL can query an old version with the `@` syntax on Delta and Iceberg tables, for example `orders@v2` or `orders@20240115093000000`. The timestamp form uses `yyyyMMddHHmmssSSS`. You can also write `VERSION AS OF 2` or `TIMESTAMP AS OF '2024-01-15 09:30:00'`.

## PySpark syntax

Managed table. Spark picks the location. Unity Catalog uses a three-part name:

```python
df.write.mode("overwrite").saveAsTable("workspace.default.orders")
```

External table. You pick the path:

```python
df.write.mode("overwrite").option("path", path).saveAsTable("workspace.default.orders")
```

The same external table in SQL:

```sql
CREATE TABLE workspace.default.orders
USING DELTA
LOCATION '/Volumes/workspace/default/raw/orders';
```

On Databricks, external storage must sit under a Unity Catalog **External Location**. On a laptop, any local folder works.

Check which kind of table you have:

```python
spark.catalog.getTable("workspace.default.orders").tableType
# 'MANAGED' or 'EXTERNAL'
```

## Commonly used code

```python
import os
import shutil
import tempfile

tmp = tempfile.mkdtemp()
external_path = os.path.join(tmp, "external_orders")

spark.sql("CREATE DATABASE IF NOT EXISTS demo_db")
orders = spark.createDataFrame(
    [(1, 101, 150.0, "paid"), (2, 102, 50.0, "pending")],
    ["order_id", "customer_id", "amount", "status"],
)
# Managed: Unity Catalog owns the data too (workspace.default.orders)
orders.write.mode("overwrite").saveAsTable("demo_db.managed_orders")
print("managed:", spark.catalog.getTable("demo_db.managed_orders").tableType)
# External: you keep the path, the catalog keeps only the metadata
orders.write.mode("overwrite").option("path", external_path).saveAsTable("demo_db.external_orders")
print("external:", spark.catalog.getTable("demo_db.external_orders").tableType)
spark.table("demo_db.managed_orders").orderBy("order_id").show()

spark.sql("DROP TABLE IF EXISTS demo_db.external_orders")
print("external files remain:", os.path.exists(external_path))
print("rows still readable:", spark.read.parquet(external_path).count())

spark.sql("DROP TABLE IF EXISTS demo_db.managed_orders")
spark.sql("DROP DATABASE IF EXISTS demo_db CASCADE")
shutil.rmtree(tmp, ignore_errors=True)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports `os` to check paths and build folders. |
| 2 | Imports `shutil` to clean the temp folder at the end. |
| 3 | Imports `tempfile` to create a local folder. |
| 5 | Creates a fresh temp folder for this run. |
| 6 | Builds the external table path inside that folder. |
| 8 | Creates the demo database if it is missing. |
| 9 | Starts building the `orders` DataFrame. |
| 10 | Defines two order rows as Python tuples. |
| 11 | Names the four columns of the DataFrame. |
| 12 | Ends the DataFrame creation call. |
| 13 | Comments the managed-table idea and the Unity Catalog name. |
| 14 | Saves a managed table. Spark chooses the location. |
| 15 | Prints the table type from the catalog. It is `MANAGED`. |
| 16 | Comments the external-table idea. |
| 17 | Saves an external table at the path you chose. |
| 18 | Prints the table type from the catalog. It is `EXTERNAL`. |
| 19 | Reads the managed table back and prints it sorted. |
| 21 | Drops only the external table metadata. |
| 22 | Prints whether the external files still exist. |
| 23 | Reads the surviving files and prints their row count. |
| 25 | Drops the managed table, which also deletes its files. |
| 26 | Drops the demo database and anything left in it. |
| 27 | Removes the temp folder and the external files. |

## Sample input

```text
order_id | customer_id | amount | status
1        | 101         | 150.0  | paid
2        | 102         | 50.0   | pending
```

## Expected output

```output
managed: MANAGED
external: EXTERNAL
+--------+-----------+------+-------+
|order_id|customer_id|amount| status|
+--------+-----------+------+-------+
|       1|        101| 150.0|   paid|
|       2|        102|  50.0|pending|
+--------+-----------+------+-------+

external files remain: True
rows still readable: 2
```

## Common mistakes

- **Dropping a managed table to "unregister" it.** Its files are deleted too. Use an external table for files you must keep.
- **Forgetting `option("path", ...)`.** Without it, `saveAsTable` creates a managed table.
- **Pointing two tables at one folder.** Two owners can overwrite each other's files.
- **Expecting Parquet time travel.** Parquet has footers, not versions. Use Delta or Iceberg for history.
- **Writing external tables to random cloud paths on Databricks.** Unity Catalog needs an External Location.
- **Assuming DROP is safe in production.** Check `tableType` before you drop anything.

## Performance tips

- Managed Delta tables on Unity Catalog get auto-optimization and predictive optimization. They are the easy, fast default.
- External tables let you keep one copy of files shared by several tools.
- Delta's `_delta_log` enables time travel, but old files cost storage. Run `VACUUM` with a retention you can afford.
- Parquet footers help predicate pushdown. Keep files reasonably sized so footers stay useful.

## Interview questions

1. What is the difference between a managed and an external table?
2. What happens to the files when you drop each kind of table?
3. How do you create an external table in PySpark?
4. What metadata does Parquet store, and what does Delta Lake add?
5. How does Spark 4.3 write a time-travel query with `@vN`?

## Practice exercises

```quiz
{
  "question": "You drop an external table. What remains on disk?",
  "options": ["Nothing, the files are deleted", "Only the metadata entry", "The data files stay intact", "The whole database"],
  "answer": 2,
  "explanation": "DROP removes catalog metadata only. External files stay, so you can read them again or register them under a new name."
}
```

```exercise
{
  "title": "Prove external files survive a drop",
  "prompt": "Write orders as an external table at external_path in database demo_db, drop the table, then print the row count read directly from the files.",
  "starter": "orders.write.mode(\"overwrite\").option(\"path\", external_path).saveAsTable(\"demo_db.external_orders\")\nspark.sql(\"DROP TABLE IF EXISTS demo_db.external_orders\")\n# print the surviving row count here",
  "solution": "orders.write.mode(\"overwrite\").option(\"path\", external_path).saveAsTable(\"demo_db.external_orders\")\nspark.sql(\"DROP TABLE IF EXISTS demo_db.external_orders\")\nprint(spark.read.parquet(external_path).count())",
  "explanation": "The drop removed metadata only. Reading the path directly proves the Parquet files and their rows are still there."
}
```

## Summary

Managed tables let Spark own both metadata and files, so DROP deletes everything. External tables keep only metadata in the catalog, so DROP leaves your files intact. Check `tableType` before dropping, and use Delta or Iceberg when you need version history and time travel. Compare the file formats in [CSV, JSON, Parquet and ORC](csv-json-parquet-orc.html), query tables in [Spark SQL and temporary views](spark-sql-and-temp-views.html), and run it yourself in Cookbook [Create managed and external tables and compare them](../../cookbook.html#n-012) and [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011).
