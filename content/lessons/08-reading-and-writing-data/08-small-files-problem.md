---
title: The Small Files Problem
summary: Many tiny files make Spark slow to plan and read; learn how they appear and how to compact them.
minutes: 14
level: Intermediate
tags: [spark, data-sources, small-files, compaction, performance]
---

## What is it?

The **small files problem** is a dataset made of thousands of tiny files instead of a
few large ones. Each file carries overhead: a listing entry, a footer, a task, and a
block of memory on the driver.

```text
bad:  10,000 files x 1 MB
good:       10 files x 1 GB
```

The total size is the same. The cost is not.

## Why do we need it?

Spark schedules work per file split. Ten thousand one-megabyte files can mean ten
thousand tasks, each doing very little. Planning the job alone can take minutes.

Small files appear naturally:

- A streaming job writes a file every few seconds.
- A partitioned write creates a folder per value, each with several files.
- An hourly batch appends to the same table.
- A job with 200 shuffle partitions writes 200 files.

## A simple real-world example

An events table receives one hourly batch. Each batch writes 200 files of 2 MB. After
one year there are 1.75 million files. A simple `count()` takes longer to list the files
than to read them.

A weekly compaction job reads the folder, coalesces it and writes 50 files of 500 MB.
Queries become fast again.

## How it works

```text
10,000 files of 1 MB
   │
   ├─ driver lists every file      (metadata pressure)
   ├─ one task per file            (10,000 tasks)
   └─ each task opens, reads, closes (open cost per file)

after compaction
   │
   ├─ 10 files of 1 GB
   └─ 10 tasks, each reading a large split
```

- `spark.sql.files.maxPartitionBytes` (default 128 MB) is the target split size.
- `spark.sql.files.openCostInBytes` (default 4 MB) is the estimated cost of opening a
  file. Many small files are packed into one partition only when the estimate allows it.
- The driver holds file metadata. Millions of files can exhaust driver memory.
- Writes create one file per task, so the number of output files follows the number of
  partitions, not the amount of data.
- On Databricks Delta Lake, `OPTIMIZE` compacts small files, and predictive optimization can run it automatically.
  Spark 4.3 AQE fan-in bound also limits merging when coalescing shuffle partitions.

## PySpark syntax

```python
# fewer files before writing: merge partitions without a full shuffle
df.coalesce(10).write.mode("overwrite").parquet(path)

# even partitions, but a full shuffle
df.repartition(10).write.mode("overwrite").parquet(path)

# cap records per file
df.write.option("maxRecordsPerFile", 1000000).parquet(path)

# tune read-side packing
spark.conf.set("spark.sql.files.maxPartitionBytes", "128MB")
spark.conf.set("spark.sql.files.openCostInBytes", "4MB")
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 11 | Forces 40 partitions and writes one small file per partition. |
| 14 | Reads all small files, merges to 2 partitions and writes them again. |
| 19 | Counts the files in the original folder. |
| 20 | Counts the files after compaction. |

## Sample input

```text
100,000 rows
written twice: once with 40 partitions, once compacted to 2
```

## Expected output

```output
small files  : 40
compact files: 2
```

## Common mistakes

- **`coalesce(1)` on a huge dataset**: one task writes everything and may run out of memory.
- **`repartition(1)` just to get one file**: this shuffles all data through one partition.
- **Never compacting an append-only table**: the file count grows forever.
- **Compacting inside the streaming query every micro-batch**: it fights the write path.
  Compact separately, on a schedule.
- **Ignoring partition folders**: you may fix the root but leave thousands of files per
  partition.
- **Assuming `count()` is cheap**: it lists and reads the files.

## Performance tips

- Target 128 MB to 1 GB per file.
- Compact with `coalesce` when reducing file count and `repartition` when you need even
  sizes or a shuffle anyway.
- Use `maxRecordsPerFile` to cap file size when the partition is huge.
- Compact partitions independently to keep the job parallel.
- Keep the layout stable: many small partitions are worse than a few big ones.
- For streaming, run a separate compaction job on the output.

## Interview questions

1. Why are many small files slower than one big file?
2. What does `spark.sql.files.openCostInBytes` control?
3. Difference between `coalesce` and `repartition` for compaction?
4. Why can small files hurt the driver?
5. How would you compact a partitioned table without rewriting everything at once?

## Practice exercises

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

Small files cost tasks, metadata and planning time. They come from many partitions,
frequent appends and high-cardinality partitions. Compact them on a schedule, target
128 MB to 1 GB per file, and never use a single partition for a large dataset.

See also [Compact many small files](../../cookbook.html#i-012) — to compact many small files into fewer ones.
