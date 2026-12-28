---
title: repartition vs coalesce
summary: Reshape a DataFrame's partitions with or without a shuffle, and pick the cheaper option.
minutes: 14
level: Intermediate
tags: [spark, performance, partitions, repartition, coalesce, shuffle]
video: repartition-coalesce
videoCaption: "repartition shuffles; coalesce merges partitions without a shuffle."
chapters:
  - { time: 0, label: "Six partitions with uneven row counts" }
  - { time: 5, label: "repartition(3) shuffles every row across the…" }
  - { time: 13, label: "All rows are redistributed, so the result is…" }
  - { time: 20, label: "coalesce(3) merges neighbouring partitions i…" }
  - { time: 28, label: "Rows move only locally" }
  - { time: 35, label: "Same 3 partitions, but the sizes stay uneven" }
  - { time: 42, label: "repartition" }
---

## What is it?

`repartition` and `coalesce` change the number of partitions in a DataFrame. `coalesce` merges adjacent partitions cheaply; `repartition` shuffles rows to spread them evenly or group them by key.

## Example

A job reads 200 partitions, filters to 1% of the rows and writes Parquet, which creates 200 tiny files. `coalesce(8)` merges them into 8 files without a network shuffle. Later, `repartition(200, "customer_id")` puts each customer in one partition for a join.

## How it works

```diagram
{"name": "repartition-coalesce", "caption": "coalesce merges neighbouring partitions with no shuffle; repartition redistributes all rows through a shuffle.", "alt": "Five partitions merged into two by coalesce, and five partitions redistributed into three by repartition."}
```

- `coalesce(n)` merges adjacent partitions with a narrow dependency; no rows cross the network.
- `coalesce` cannot increase the partition count unless you pass `shuffle=True`.
- Merging is uneven: existing partitions keep their rows, so one output partition can be much larger.
- `repartition(n)` runs a full shuffle and spreads rows evenly.
- `repartition(n, "col")` hashes rows by column, so equal keys share a partition.

## Code

The input is a 1,000-row DataFrame from `spark.range`.

```python
from pyspark.sql import functions as F

df = spark.range(0, 1000)

print("start:", df.rdd.getNumPartitions())

merged = df.coalesce(2)
print("coalesce:", merged.rdd.getNumPartitions())
print("rows per partition:", merged.rdd.glom().map(len).collect())

spread = df.repartition(8)
print("repartition:", spread.rdd.getNumPartitions())
print("rows per partition:", spread.rdd.glom().map(len).collect())

by_key = df.withColumn("key", F.col("id") % 10).repartition(4, "key")
print("by key:", by_key.rdd.getNumPartitions())
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3 | Creates a DataFrame with 1,000 rows and the default partition count. |
| 5 | Prints the starting partition count. |
| 7-9 | Merges partitions into 2 without moving rows between executors and prints the count and sizes. |
| 11-13 | Shuffles the rows into 8 roughly equal partitions and prints the count and sizes. |
| 15-16 | Adds a key column, hashes rows by it into 4 partitions and prints the count. |

Expected output:

```output
start: 8
coalesce: 2
rows per partition: [4000, 4000]  (illustrative; sizes can differ)
repartition: 8
rows per partition: [125, 125, 125, 125, 125, 125, 125, 125]
by key: 4
```

The exact starting partition count depends on the machine's cores.

## Common mistakes

- **`coalesce(1)` on a large DataFrame**: one task does all the work.
- **Using `repartition` when reducing partitions**: it pays for a shuffle you do not need.
- **Forgetting that coalesce can leave skew**: merged partitions keep their original sizes.
- **Repartitioning before a filter**: filter first so less data moves.

## Practice

```quiz
{
  "question": "Which operation avoids a shuffle when reducing partitions?",
  "options": ["repartition(4)", "coalesce(4)", "orderBy('id')", "groupBy('id')"],
  "answer": 1,
  "explanation": "coalesce merges adjacent partitions with a narrow dependency, so no rows cross the network."
}
```

```exercise
{
  "title": "Merge after filtering",
  "prompt": "Filter df to 10 rows and merge the result into 2 partitions before writing.",
  "starter": "small = df.filter(...).coalesce(...)",
  "solution": "small = df.filter(\"id < 10\").coalesce(2)\nsmall.write.mode(\"overwrite\").parquet(out_path)",
  "explanation": "The filter shrinks the data, so coalescing to 2 avoids many tiny output files."
}
```

## Summary

`coalesce` merges partitions cheaply but unevenly. `repartition` shuffles for even sizes or a key layout. Shrink the data before reshaping it.

See also [repartition vs coalesce](../../cookbook.html#j-001).
