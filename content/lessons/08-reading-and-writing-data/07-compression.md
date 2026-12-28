---
title: Compression
summary: Shrink files with the right codec, and know when compression costs you parallelism.
minutes: 13
level: Intermediate
tags: [spark, data-sources, compression, parquet, csv, storage]
---

## What is it?

Compression encodes data with fewer bytes. Spark reads and writes compressed files through a **codec** such as `snappy`, `gzip`, `zstd`, `lz4`, `bzip2` or `deflate`. You ask for a codec when writing, and Spark reads compressed files automatically.

## Example

A log pipeline writes 1 TB of JSON per day. With `gzip` it becomes about 100 GB, but each `.json.gz` file is read by a single task, so 100 files allow only 100 tasks. Writing Parquet with `snappy` gives larger files, but each stays splittable and columnar, so the job finishes faster.

## How it works

- Text formats (CSV, JSON) compress the whole stream. `gzip` files are not splittable; `bzip2` is splittable but slow; `snappy` is fast and splittable.
- Parquet and ORC compress block by block inside the file, so the file stays splittable.
- Compression is per file: many small compressed files still mean many tasks.
- The codec must match the file extension when Spark infers the format, such as `.csv.gz`.
- Spark reads compressed files automatically; you rarely pass a codec on read.

## Code

Input: 200,000 rows with an id, a double value and a repeated label.

```python
import os
import tempfile

tmp = tempfile.mkdtemp()

df = spark.range(0, 200000).selectExpr(
    "id", "cast(id as double) as value", "'some repeated text' as label"
)

def folder_size(path):
    return sum(
        os.path.getsize(os.path.join(root, name))
        for root, _, files in os.walk(path)
        for name in files
    )

plain = os.path.join(tmp, "plain")
snappy = os.path.join(tmp, "snappy")
gzip_path = os.path.join(tmp, "gzip")

df.write.mode("overwrite").option("compression", "none").parquet(plain)
df.write.mode("overwrite").option("compression", "snappy").parquet(snappy)
df.write.mode("overwrite").option("compression", "gzip").csv(gzip_path)

print("plain parquet :", folder_size(plain))
print("snappy parquet:", folder_size(snappy))
print("gzip csv      :", folder_size(gzip_path))
```

| Line | What it does |
| --- | --- |
| 1-4 | Imports helpers and creates a temp folder. |
| 6-8 | Builds 200,000 rows with an id, a double value and a repeated label. |
| 10-15 | Defines `folder_size`, which sums all file sizes under a folder. |
| 17-19 | Builds one output path per codec. |
| 21 | Writes Parquet with no compression, as a size baseline. |
| 22 | Writes the same data with the fast `snappy` codec. |
| 23 | Writes CSV with `gzip`; the files get a `.csv.gz` extension. |
| 25 | Prints the total size of the uncompressed Parquet folder. |
| 26 | Sums the file sizes in the snappy folder and prints them. |
| 27 | Prints the total size of the gzip CSV folder. |

Expected output:

```output
plain parquet : 1942210
snappy parquet: 1116855
gzip csv      : 400468
```

Exact sizes vary by Spark version and codec implementation. The order usually holds: gzip CSV is smallest, snappy Parquet is in the middle, uncompressed Parquet is largest.

## Common mistakes

- **Gzipping huge CSV files.** Each file becomes one non-splittable task.
- **Compressing already compressed data.** An outer gzip around Parquet adds little.
- **Writing `.csv` with gzip and reading it as plain text.** The extension no longer matches the content.
- **Assuming smaller files are always faster.** Decompression costs CPU.

## Practice

```quiz
{
  "question": "Why is gzip a poor choice for very large CSV files that Spark must read in parallel?",
  "options": ["It is lossy", "The file is not splittable", "Spark cannot read gzip", "It changes the schema"],
  "answer": 1,
  "explanation": "A gzip stream must be decompressed from the start, so one file is handled by one task."
}
```

```exercise
{
  "title": "Compare two codecs",
  "prompt": "Write df as Parquet with snappy and with zstd, then print the size of each folder.",
  "starter": "df.write.option(\"compression\", ...).parquet(...)",
  "solution": "df.write.mode(\"overwrite\").option(\"compression\", \"snappy\").parquet(snappy_path)\ndf.write.mode(\"overwrite\").option(\"compression\", \"zstd\").parquet(zstd_path)\nprint(folder_size(snappy_path), folder_size(zstd_path))",
  "explanation": "zstd usually produces smaller files; snappy decompresses faster. Measure both for your workload."
}
```

## Summary

Compression saves storage and I/O, but the codec matters. Use block-based compression for big data: prefer Parquet or ORC with `snappy` or `zstd`, and avoid gzipping huge text files that must be read in parallel.

See also [Control compression when writing](../../cookbook.html#i-008) — to control compression when writing files.
