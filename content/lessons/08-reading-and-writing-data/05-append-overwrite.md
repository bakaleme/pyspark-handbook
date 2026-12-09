---
title: Append vs Overwrite
summary: Grow a history with append, rebuild a snapshot with overwrite, and choose the pattern that keeps data correct.
minutes: 13
level: Intermediate
tags: [spark, data-sources, writing, append, overwrite, idempotency]
---

## What is it?

`append` and `overwrite` are the two write modes you will use in almost every pipeline.

- **Append** adds new data next to the old data. Nothing is deleted.
- **Overwrite** replaces the old data with the new data.

The mode is not just a technical detail. It decides whether a rerun duplicates rows or
repairs them.

## Why do we need it?

Different datasets have different lifecycles:

- Events only grow. Append fits.
- A "current state" table must reflect the latest snapshot. Overwrite fits.
- A late-arriving day must be rebuilt. A partition overwrite fits.

Using append for a snapshot duplicates rows on every run. Using overwrite for an event
log deletes history. The wrong choice is silent and expensive.

## A simple real-world example

A shop has two outputs:

- `event_log`: every page view, order and payment. It only grows.
- `sales_today`: total sales per city for today. It is rebuilt each hour.

The event log uses `append`. The sales snapshot uses `overwrite`. A late order for
yesterday uses a partition overwrite for yesterday only.

## How it works

```text
append                          overwrite
path/                           path/
  part-0001.parquet  (run 1)       part-0007.parquet  (new run)
  part-0002.parquet  (run 2)     (old files deleted)
  part-0003.parquet  (run 3)

read = all files together       read = only the new files
```

- On a file sink, append adds new files. The reader sees the union of all files.
- Overwrite deletes the target directory (or the touched partitions) before writing.
- On a table, append adds rows and overwrite replaces the table content.
- `insertInto` matches columns by position. `saveAsTable` matches by name.
- With dynamic partition overwrite, `overwrite` only replaces partitions present in the
  new DataFrame.
- On Delta Lake in Unity Catalog, overwrites are atomic. SQL
  `INSERT ... REPLACE WHERE ...` replaces only the matching rows or partitions.

## PySpark syntax

```python
df.write.mode("append").parquet(path)
df.write.mode("overwrite").parquet(path)

df.write.mode("append").insertInto("analytics.events")
df.write.mode("overwrite").saveAsTable("analytics.sales_snapshot")

# replace only the days present in df
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")
df.write.mode("overwrite").partitionBy("order_date").parquet(path)
```

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
events_path = os.path.join(tmp, "events")
snapshot_path = os.path.join(tmp, "snapshot")

batch1 = spark.createDataFrame([(1, "view"), (2, "buy")], ["event_id", "event_type"])
batch2 = spark.createDataFrame([(3, "view")], ["event_id", "event_type"])

batch1.write.mode("append").parquet(events_path)
batch2.write.mode("append").parquet(events_path)

# a snapshot is rebuilt, not grown
batch1.write.mode("overwrite").parquet(snapshot_path)
batch2.write.mode("overwrite").parquet(snapshot_path)

spark.read.parquet(events_path).count()    # 3
spark.read.parquet(snapshot_path).count()  # 1
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 11 | Creates the events folder with the first batch. |
| 12 | Adds the second batch; the folder now holds both. |
| 15 | Creates the snapshot with the first batch. |
| 16 | Replaces the snapshot with the second batch; only one row remains. |

## Sample input

```text
batch1: (1, view), (2, buy)
batch2: (3, view)
```

## Expected output

```output
events count: 3
snapshot count: 1

snapshot content
+--------+----------+
|event_id|event_type|
+--------+----------+
|       3|      view|
+--------+----------+
```

## Common mistakes

- **Appending a full snapshot**: rows multiply on every run.
- **Overwriting an event log**: history disappears.
- **Appending the same batch twice after a retry**: duplicates. Make the write
  idempotent or deduplicate on read.
- **Using `insertInto` with columns in a different order**: values land in the wrong
  columns because it matches by position.
- **Expecting append to merge schemas**: new columns can break readers.
- **Forgetting dynamic partition overwrite**: a one-day fix rewrites all days.

## Performance tips

- Append is cheap: no rewrite of old data.
- Overwrite of a huge table is expensive: prefer partition overwrite.
- Compact small appended files periodically.
- Keep the target schema stable so appends stay simple.
- Use a table format with `MERGE` when you need upserts instead of append or overwrite.

## Interview questions

1. When should a pipeline append instead of overwrite?
2. How can an append create duplicates, and how do you prevent it?
3. What does dynamic partition overwrite do?
4. What is the difference between `insertInto` and `saveAsTable`?
5. How would you rebuild one day of a partitioned table?

## Practice exercises

```quiz
{
  "question": "Which pattern fits a table that must always show the latest snapshot?",
  "options": ["Append every run", "Overwrite every run", "Ignore after the first run", "Append and never read"],
  "answer": 1,
  "explanation": "A snapshot represents the current state, so each run replaces the previous one with overwrite."
}
```

```exercise
{
  "title": "Grow events, rebuild a snapshot",
  "prompt": "Append df to events_path and overwrite snapshot_path with the same df.",
  "starter": "df.write...\n# second write here",
  "solution": "df.write.mode(\"append\").parquet(events_path)\ndf.write.mode(\"overwrite\").parquet(snapshot_path)",
  "explanation": "The event path keeps history; the snapshot path keeps only the latest data."
}
```

## Summary

Append grows data, overwrite replaces it. Match the mode to the meaning of the dataset:
event history appends, current-state snapshots overwrite, and late partitions use dynamic
partition overwrite.

See also [Append a daily batch to a partitioned table](../../cookbook.html#i-009) — to append a daily batch into a partitioned table.
