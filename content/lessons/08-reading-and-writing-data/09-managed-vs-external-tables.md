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

A **table** is a name plus metadata: columns, format and where the files are. A **managed table** is owned by Spark or Unity Catalog, which owns both metadata and data files. An **external table** stores only metadata in the catalog; you choose the storage path. Dropping a managed table deletes metadata and files; dropping an external table deletes only metadata.

## Example

Your team keeps raw files in cloud storage owned by another team. Register that folder as an external table to query it safely, and write a cleaned snapshot as a managed Delta table. If someone drops the external table, the raw files survive.

## How it works

- Managed: `DROP TABLE` deletes metadata and files. External: `DROP TABLE` deletes only metadata; the files stay.
- `df.write.saveAsTable(name)` creates a managed table. Adding `.option("path", path)` creates an external table at that path. In SQL, use `CREATE TABLE ... LOCATION '...'`.
- Check the kind with `spark.catalog.getTable(name).tableType`, which returns `MANAGED` or `EXTERNAL`.
- On Databricks, external storage must sit under a Unity Catalog External Location.
- Parquet stores schema and statistics in a footer but has no versions. Delta Lake's `_delta_log` and Iceberg metadata add version history; Spark 4.3 SQL can query `orders@v2` or `orders@20240115093000000`.

## Code

Input: two small orders written once as a managed table and once as an external table.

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

| Line | What it does |
| --- | --- |
| 1-3 | Imports `os`, `shutil` and `tempfile`. |
| 5-6 | Creates a temp folder and the external table path. |
| 8 | Creates the demo database if it is missing. |
| 9-12 | Builds an `orders` DataFrame with two rows. |
| 13 | Comments the managed-table idea and the Unity Catalog name. |
| 14 | Saves a managed table. Spark chooses the location. |
| 15 | Prints the table type from the catalog: `MANAGED`. |
| 16 | Comments the external-table idea. |
| 17 | Saves an external table at the path you chose. |
| 18 | Prints the table type from the catalog: `EXTERNAL`. |
| 19 | Reads the managed table back and shows it sorted. |
| 21 | Drops only the external table metadata. |
| 22 | Prints whether the external files still exist: `True`. |
| 23 | Reads the surviving files and prints their row count: 2. |
| 25 | Drops the managed table, which also deletes its files. |
| 26 | Drops the demo database and anything left in it. |
| 27 | Removes the temp folder and the external files. |

Expected output:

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

## Practice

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

Managed tables let Spark own metadata and files, so `DROP` deletes everything. External tables keep only metadata, so `DROP` leaves files intact. Check `tableType` before dropping, and use Delta or Iceberg for version history.

See also [Create managed and external tables and compare them](../../cookbook.html#n-012) and [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011).
