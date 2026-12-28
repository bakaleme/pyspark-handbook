---
title: Write Modes
summary: "Choose what happens when the output already exists: error, overwrite, append or ignore."
minutes: 12
level: Intermediate
tags: [spark, data-sources, writing, save-modes]
---

## What is it?

A **write mode** tells Spark what to do when the output path or table already exists. `error` (also `errorifexists`) fails and is the default, `overwrite` replaces the data, `append` adds files or rows, and `ignore` does nothing if the target exists.

## Example

A pipeline writes orders every hour. New orders append to the events table, the `orders_current` snapshot is rebuilt with overwrite, and a seed file of country codes is written once with ignore. Each dataset needs a different mode.

## How it works

- For file sinks, `overwrite` deletes the target directory first; `append` only adds new part files and does not check duplicates.
- `ignore` returns without writing when the target exists; `error` raises `AnalysisException`.
- With `spark.sql.sources.partitionOverwriteMode=dynamic`, overwrite replaces only the partitions present in the new data. This is the safe way to rewrite one day.
- For tables, `overwrite` replaces the contents. `insertInto` matches columns by position; `saveAsTable` matches by name.
- Spark 4.3 SQL adds `INSERT ... REPLACE WHERE` with an explicit column list on catalogs that support it (Delta Lake, Unity Catalog). Plain file paths use `mode("overwrite")`.

## Code

Input: a first batch of two orders and a second batch of one order.

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
out = os.path.join(tmp, "orders")

df = spark.createDataFrame(
    [(1, 100.0, "paid"), (2, 50.0, "pending")],
    ["order_id", "amount", "status"],
)

df.write.mode("overwrite").parquet(out)

more = spark.createDataFrame([(3, 75.0, "paid")], ["order_id", "amount", "status"])
more.write.mode("append").parquet(out)

more.write.mode("ignore").parquet(out)

result = spark.read.parquet(out)
result.show()
print("count after append and ignore:", result.count())
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build a throwaway output path. |
| 4-5 | Creates a temp folder and the `orders` output path inside it. |
| 7-10 | Builds the first batch: two orders with id, amount and status. |
| 12 | `overwrite` write: replaces the output folder with the first DataFrame. |
| 14 | Builds the second batch: one more paid order. |
| 15 | `append` write: adds the second DataFrame as new Parquet files next to the first. |
| 17 | `ignore` write: sees the folder exists and writes nothing. |
| 19 | Reads the folder back into a DataFrame. |
| 20 | Shows the rows: 2 from the first batch plus 1 appended. |
| 21 | Prints the row count, 3. |

Expected output:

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

- **Relying on the default mode.** The second run fails with a path-already-exists error.
- **Appending a full snapshot.** Every run duplicates the rows; use overwrite or a merge.
- **Overwriting a shared parent folder.** Other jobs' data disappears.
- **Expecting `ignore` to update data.** It does nothing when the target exists.

## Practice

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

Write modes decide how Spark treats an existing target. `error` is the default and stops reruns, `overwrite` replaces, `append` adds and `ignore` skips. Pick the mode that matches the meaning of the dataset, not just the one that avoids errors.

See also [Write modes: append vs overwrite](../../cookbook.html#i-006) — to compare append against overwrite while writing.
