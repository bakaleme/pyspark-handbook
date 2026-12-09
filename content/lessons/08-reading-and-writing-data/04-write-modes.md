---
title: Write Modes
summary: "Choose what happens when the output already exists: error, overwrite, append or ignore."
minutes: 12
level: Intermediate
tags: [spark, data-sources, writing, save-modes]
---

## What is it?

A **write mode** tells Spark what to do when the output path or table already exists.
Spark supports four modes:

- `error` (also called `errorifexists`) - fail. This is the default.
- `overwrite` - replace the existing data.
- `append` - add new files to the existing data.
- `ignore` - do nothing if the output exists.

```python
df.write.mode("append").parquet(path)
```

## Why do we need it?

Jobs run again. A retry, a backfill or a daily schedule all hit the same output path. If
you do not choose a mode, the default `error` stops the job the second time it runs.

The mode also decides correctness. Appending a full snapshot twice duplicates every row.
Overwriting a shared folder can delete another job's data.

## A simple real-world example

A pipeline writes orders every hour:

- New orders go to the events table with `append`.
- The `orders_current` snapshot is rebuilt with `overwrite`.
- A seed file of country codes is written once with `ignore`.

Each dataset needs a different mode.

## How it works

```text
write request
     │
     ├── path exists? ── no ──▶ write
     │
     └── yes ──▶ mode?
                  ├── error     ▶ raise AnalysisException
                  ├── overwrite ▶ delete target, then write
                  ├── append    ▶ add new files / rows
                  └── ignore    ▶ return without writing
```

- For file sinks, `overwrite` deletes the target directory first.
- `append` just adds new part files. It does not check for duplicates.
- For managed tables, `overwrite` replaces the table contents and can change the schema.
- With `spark.sql.sources.partitionOverwriteMode=dynamic`, an overwrite only replaces the
  partitions present in the new data. This is the safe way to rewrite one day.

## PySpark syntax

```python
df.write.mode("overwrite").parquet(path)
df.write.mode("append").json(path)
df.write.mode("ignore").csv(path)
df.write.mode("error").orc(path)

# Same write, spelled out: .parquet(out) is shorthand for format + path + save()
df.write.format("parquet").mode("overwrite").option("path", out).save()
df.write.mode("overwrite").parquet(out)

# Tables: two-level names for a local catalog, three-level for Unity Catalog
df.write.mode("overwrite").saveAsTable("analytics.orders")
df.write.mode("overwrite").saveAsTable("workspace.default.orders")  # Unity Catalog
df.write.mode("append").insertInto("workspace.default.orders")
```

For tables on catalogs that support it (Delta Lake / Unity Catalog), Spark 4.3 SQL also
offers a targeted replace with an explicit column list — only the matching rows are
replaced, the rest of the table is untouched:

```sql
INSERT INTO TABLE workspace.default.orders (order_id, amount, status)
REPLACE WHERE status = 'paid'
SELECT order_id, amount, status FROM staging_orders WHERE status = 'paid';
```

Plain file paths have no `REPLACE WHERE`: use `mode("overwrite")` (optionally with dynamic
partition overwrite, below) for files.

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
out = os.path.join(tmp, "orders")

df = spark.createDataFrame(
    [(1, 100.0, "paid"), (2, 50.0, "pending")],
    ["order_id", "amount", "status"],
)

# first write creates the folder
df.write.mode("overwrite").parquet(out)

# a second batch is added without touching the first
more = spark.createDataFrame([(3, 75.0, "paid")], ["order_id", "amount", "status"])
more.write.mode("append").parquet(out)

# ignore does nothing because the folder exists
more.write.mode("ignore").parquet(out)

spark.read.parquet(out).count()
```

## Line-by-line explanation

Lines refer to the `## Commonly used code` block above.

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build a throwaway output path. |
| 4-5 | Creates a temp folder and the `orders` output path inside it. |
| 7-10 | Builds the first batch: two orders with id, amount and status. |
| 12 | Comment: the first write creates the folder. |
| 13 | `overwrite` write: replaces the output folder with the first DataFrame. |
| 15 | Comment: a second batch is added without touching the first. |
| 16 | Builds the second batch: one more paid order. |
| 17 | `append` write: adds the second DataFrame as new Parquet files next to the first. |
| 19 | Comment: `ignore` does nothing because the folder already exists. |
| 20 | `ignore` write: sees the folder exists and writes nothing. |
| 22 | Reads the folder back and counts rows — 3 (2 first batch + 1 appended). |

## Sample input

```text
first batch
order_id | amount | status
1        | 100.0  | paid
2        | 50.0   | pending

second batch
order_id | amount | status
3        | 75.0   | paid
```

## Expected output

```output
+--------+------+-------+
|order_id|amount|status |
+--------+------+-------+
|       1| 100.0|paid   |
|       2|  50.0|pending|
|       3|  75.0|paid   |
+--------+------+-------+

count after append and ignore: 3
```

## Common mistakes

- **Relying on the default mode**: the second run fails with a path-already-exists error.
- **Appending a full snapshot**: every run duplicates the rows. Use overwrite or a merge.
- **Overwriting a shared parent folder**: other partitions disappear.
- **Expecting `ignore` to update data**: it does nothing when the target exists.
- **Assuming `append` deduplicates**: it does not. The same file can be added twice.
- **Overwriting a table and losing the schema**: write with the full column set.

## Performance tips

- Use `append` for growing event data and `overwrite` for small rebuilt snapshots.
- Use dynamic partition overwrite to replace one day without rewriting everything.
- Writing files? `.parquet(out)` and `.format("parquet").option("path", out).save()` are the same write; prefer the explicit `format(...).mode(...).option("path", ...).save()` form when options beyond the path matter.
- Writing a Unity Catalog table? Use the three-level name — `saveAsTable("workspace.default.orders")` — and the table schema is enforced on write. For a targeted SQL replace on such tables, Spark 4.3 supports `INSERT ... REPLACE WHERE` with a column list (see `## PySpark syntax`).
- Keep file sizes healthy: append many small files and you get the small-files problem.
- Write once per job when possible; each write is a separate job.
- After an overwrite, downstream caches may be stale. Refresh them.

## Interview questions

1. What is the default write mode in Spark?
2. What is the difference between `overwrite` and `append`?
3. When would you use `ignore`?
4. How does dynamic partition overwrite change the meaning of `overwrite`?
5. Why can `append` create duplicates?

## Practice exercises

```quiz
{
  "question": "What happens when you write to an existing path with the default mode?",
  "options": ["Data is appended", "Data is overwritten", "The job fails", "Nothing is written"],
  "answer": 2,
  "explanation": "The default mode is error/errorifexists, so Spark raises an AnalysisException when the path exists."
}
```

```exercise
{
  "title": "Append paid orders safely",
  "prompt": "Write only paid orders to the events path with append, then write the full snapshot to a separate snapshot path with overwrite.",
  "starter": "paid = df.filter(\"status = 'paid'\")\n# write both outputs here",
  "solution": "paid = df.filter(\"status = 'paid'\")\npaid.write.mode(\"append\").parquet(events_path)\ndf.write.mode(\"overwrite\").parquet(snapshot_path)",
  "explanation": "Append grows the event history; overwrite rebuilds the current snapshot from scratch."
}
```

## Summary

Write modes decide how Spark treats an existing target. `error` is the default and is
safe but stops reruns. `overwrite` replaces, `append` adds and `ignore` skips. Pick the
mode that matches the meaning of the dataset, not just the one that avoids errors.

See also [Write modes: append vs overwrite](../../cookbook.html#i-006) — to compare append against overwrite while writing.
