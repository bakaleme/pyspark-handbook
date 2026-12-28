---
title: Append vs Overwrite
summary: Grow a history with append, rebuild a snapshot with overwrite, and choose the pattern that keeps data correct.
minutes: 13
level: Intermediate
tags: [spark, data-sources, writing, append, overwrite, idempotency]
---

## What is it?

`append` and `overwrite` are the two write modes used in almost every pipeline. Append adds new data next to old data and deletes nothing; overwrite replaces old data with new data. The mode decides whether a rerun duplicates rows or repairs them.

## Example

A shop has an `event_log` that only grows and a `sales_today` snapshot rebuilt each hour. The log appends, the snapshot overwrites, and a late order for yesterday uses a partition overwrite for yesterday only.

## How it works

- On a file sink, append adds new files and readers see the union; overwrite deletes the target directory (or touched partitions) before writing.
- On a table, append adds rows and overwrite replaces the content. `insertInto` matches columns by position; `saveAsTable` matches by name.
- With `spark.sql.sources.partitionOverwriteMode=dynamic`, overwrite replaces only partitions present in the new DataFrame.
- On Delta Lake in Unity Catalog, overwrites are atomic, and SQL `INSERT ... REPLACE WHERE` replaces only the matching rows or partitions.

## Code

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

batch1.write.mode("overwrite").parquet(snapshot_path)
batch2.write.mode("overwrite").parquet(snapshot_path)

print("events count:", spark.read.parquet(events_path).count())
snapshot = spark.read.parquet(snapshot_path)
print("snapshot count:", snapshot.count())
print("snapshot content")
snapshot.show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build throwaway output paths. |
| 4-6 | Creates a temp folder, an events path and a snapshot path. |
| 8-9 | Creates two small event batches. |
| 11-12 | Appends both batches to the events folder, so history grows. |
| 14-15 | Overwrites the snapshot folder with each batch in turn, so only the latest remains. |
| 17 | Prints the events count, 3. |
| 18 | Reads the snapshot folder back into a DataFrame. |
| 19 | Prints the snapshot count, 1. |
| 20 | Prints a label before the table. |
| 21 | Shows the remaining snapshot row. |

Expected output:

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

- **Appending a full snapshot.** Rows multiply on every run.
- **Overwriting an event log.** History disappears.
- **Appending the same batch twice after a retry.** This creates duplicates; make the write idempotent or deduplicate on read.
- **Using `insertInto` with columns in a different order.** Values land in the wrong columns because it matches by position.

## Practice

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

Append grows data and overwrite replaces it. Match the mode to the meaning of the dataset: event history appends, current-state snapshots overwrite, and late partitions use dynamic partition overwrite.

See also [Append a daily batch to a partitioned table](../../cookbook.html#i-009) — to append a daily batch into a partitioned table.
