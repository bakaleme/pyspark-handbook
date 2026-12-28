---
title: The Small Files Problem
summary: Many tiny files make Spark slow to plan and read; learn how they appear and how to compact them.
minutes: 14
level: Intermediate
tags: [spark, data-sources, small-files, compaction, performance]
---

## What is it?

The **small files problem** is a dataset made of thousands of tiny files instead of a few large ones. Each file carries overhead: a listing entry, a footer, a task and driver memory.

## Example

An events table receives one hourly batch of 200 files of 2 MB. After a year there are 1.75 million files, and a simple `count()` takes longer to list them than to read them. A weekly compaction job coalesces the folder into 50 files of 500 MB.

## How it works

- Spark schedules work per file split. Ten thousand 1 MB files can mean ten thousand tasks, each doing very little, and planning alone can take minutes.
- `spark.sql.files.maxPartitionBytes` (default 128 MB) is the target split size. `spark.sql.files.openCostInBytes` (default 4 MB) estimates the cost of opening a file.
- The driver holds file metadata, so millions of files can exhaust driver memory.
- Writes create one file per task, so the output count follows the number of partitions, not the data size. Small files come from frequent appends, streaming micro-batches, many shuffle partitions and high-cardinality partitions.
- Compact with `coalesce` for no shuffle or `repartition` for a full shuffle, targeting 128 MB to 1 GB per file. On Delta Lake, `OPTIMIZE` compacts files.

## Code

Input: 100,000 rows written once with 40 partitions, then compacted to 2.

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
small_path = os.path.join(tmp, "small")
compact_path = os.path.join(tmp, "compact")

df = spark.range(0, 100000)

# 40 partitions produce up to 40 files, each tiny
df.repartition(40).write.mode("overwrite").parquet(small_path)

# compaction: read everything, merge to 2 partitions, write again
spark.read.parquet(small_path).coalesce(2).write.mode("overwrite").parquet(compact_path)

def count_files(path):
    return sum(len(files) for _, _, files in os.walk(path))

print("small files  :", count_files(small_path))
print("compact files:", count_files(compact_path))
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile` to build temporary paths. |
| 4-6 | Creates a temp folder plus paths for the small and compacted output. |
| 8 | Creates a 100,000-row DataFrame with one `id` column. |
| 11 | Forces 40 partitions and writes up to 40 small files. |
| 14 | Reads all small files, merges to 2 partitions and writes them again. |
| 16-17 | Defines a helper that counts files in a folder. |
| 19 | Prints the file count in the original folder: 40. |
| 20 | Prints the file count after compaction: 2. |

Expected output:

```output
small files  : 40
compact files: 2
```

## Common mistakes

- **`coalesce(1)` on a huge dataset.** One task processes everything and may run out of memory.
- **`repartition(1)` to get one file.** This shuffles all data through one partition.
- **Never compacting an append-only table.** The file count grows forever.
- **Compacting inside a streaming query every micro-batch.** It fights the write path; compact separately on a schedule.

## Practice

```quiz
{
  "question": "Why does coalesce(1) risk failure on a large dataset?",
  "options": ["It deletes data", "All data is processed by one task", "It changes the schema", "It disables compression"],
  "answer": 1,
  "explanation": "coalesce(1) leaves a single partition, so one task reads and writes everything and can run out of memory."
}
```

```exercise
{
  "title": "Compact a folder",
  "prompt": "Read small_path, merge it into 4 partitions and write it to compact_path with overwrite.",
  "starter": "spark.read.parquet(small_path)...",
  "solution": "spark.read.parquet(small_path).coalesce(4).write.mode(\"overwrite\").parquet(compact_path)",
  "explanation": "coalesce reduces the number of tasks, so the write produces fewer, larger files."
}
```

## Summary

Small files cost tasks, metadata and planning time. They come from many partitions, frequent appends and high-cardinality partitions. Compact them on a schedule, target 128 MB to 1 GB per file, and never use a single partition for a large dataset.

See also [Compact many small files](../../cookbook.html#i-012) — to compact many small files into fewer ones.
