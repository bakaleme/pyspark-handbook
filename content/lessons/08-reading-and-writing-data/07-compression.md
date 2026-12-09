---
title: Compression
summary: Shrink files with the right codec, and know when compression costs you parallelism.
minutes: 13
level: Intermediate
tags: [spark, data-sources, compression, parquet, csv, storage]
---

## What is it?

Compression encodes data with fewer bytes. Spark reads and writes compressed files
through a **codec** such as `snappy`, `gzip`, `zstd`, `lz4`, `bzip2` or `deflate`.

```python
df.write.option("compression", "zstd").parquet(path)
```

Spark reads compressed files automatically. You rarely pass a codec on read.

## Why do we need it?

Storage and I/O are often the bottleneck:

- Less data on disk means cheaper storage.
- Less data over the network means faster shuffles and reads.
- A 10x smaller file can be read 10x faster when the CPU is not the limit.

But compression has a cost. Some codecs are slow to decompress. Some compressed files
cannot be split, so one huge file is read by one task.

## A simple real-world example

A log pipeline writes 1 TB of JSON per day. With `gzip` it becomes about 100 GB, but each
`.json.gz` file is read by a single task. With 100 files, only 100 tasks can run.

Writing Parquet with `snappy` gives bigger files but each file is splittable and columnar.
The job finishes faster even though the files are larger.

## How it works

```text
uncompressed:  [ 1000 MB ]  ── 8 tasks ──▶ fast parallel read
gzip:          [  100 MB ]  ── 1 file  ──▶ 1 task reads everything
parquet+snappy:[  250 MB ]  ── row groups ─▶ 8 tasks, only needed columns
```

- Text formats (CSV, JSON) compress the whole stream. `gzip` files are not splittable.
- `bzip2` is splittable but slow. `snappy` is fast and splittable.
- Parquet and ORC compress inside the file, block by block. The file stays splittable.
- The codec must match the file extension when the format is inferred (`.csv.gz`).
- Compression is per file. Many small compressed files still mean many tasks.

## PySpark syntax

```python
df.write.option("compression", "snappy").parquet(path)
df.write.option("compression", "gzip").csv(path)
df.write.option("compression", "zstd").json(path)
df.write.option("compression", "lz4").orc(path)

# defaults for the whole session
spark.conf.set("spark.sql.parquet.compression.codec", "zstd")
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 21 | Writes Parquet with no compression, as a size baseline. |
| 22 | Writes the same data with the fast `snappy` codec. |
| 23 | Writes CSV with `gzip`; the files get a `.csv.gz` extension. |
| 25 | Prints the total size of the uncompressed Parquet folder. |
| 26 | Sums the file sizes in the snappy folder and prints them. |
| 27 | Prints the total size of the gzip CSV folder. |

## Sample input

```text
200,000 rows
id: 0..199999
value: double
label: "some repeated text"
```

## Expected output

```output
plain parquet : 1942210
snappy parquet: 1116855
gzip csv      : 400468
```

Exact sizes vary by Spark version and codec implementation. The order usually holds:
gzip CSV is smallest, snappy Parquet is in the middle, uncompressed Parquet is largest.

## Common mistakes

- **Gzipping huge CSV files**: each file becomes one non-splittable task.
- **Compressing already compressed data**: an outer gzip around Parquet adds little.
- **Writing `.csv` with gzip and reading it as plain text**: the extension no longer
  matches the content.
- **Assuming smaller files are always faster**: decompression costs CPU.
- **Using one codec everywhere**: pick per format and per access pattern.
- **Forgetting that many small files stay many small files** after compression.

## Performance tips

- Use Parquet or ORC with `snappy` for fast analytics, `zstd` when storage matters more.
- Use `gzip` for archive data that is read rarely and in full.
- Keep files large enough to be split (128 MB or more).
- Measure: compress, then time a real query, not just the file size.
- Avoid re-compressing Parquet with an outer codec.

## Interview questions

1. Why can a gzip CSV file reduce parallelism?
2. Which formats stay splittable after compression?
3. When would you choose `zstd` over `snappy`?
4. Does Spark need the codec option when reading a `.csv.gz` file?
5. How does Parquet compression differ from gzipping a whole CSV?

## Practice exercises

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

Compression saves storage and I/O, but the codec matters. Use splittable, block-based
compression for big data, prefer Parquet or ORC with snappy or zstd, and avoid gzipping
huge text files that must be read in parallel.

See also [Control compression when writing](../../cookbook.html#i-008) — to control compression when writing files.
