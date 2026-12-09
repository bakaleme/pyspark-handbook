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

Both `repartition` and `coalesce` change the number of partitions in a DataFrame.

```python
df.repartition(8)      # full shuffle
df.coalesce(2)         # merge partitions
```

They look similar but do very different work.

## Why do we need it?

The partition count decides how much work runs in parallel and how many output files
you get.

- After a filter removes 90% of the rows, you may want fewer partitions before writing.
- Before a join, you may want rows with the same key in the same partition.
- Too many partitions mean tiny tasks and many small files.
- Too few partitions mean idle cores or one overloaded task.

## A simple real-world example

A job reads 200 partitions, filters to 1% of the rows and writes to Parquet. Each
partition now holds a few rows, so 200 tiny files are written. `coalesce(8)` before the
write merges the tiny partitions into 8 reasonable files without moving rows across the
network.

Later the same job joins on `customer_id`. `repartition(200, "customer_id")` shuffles
rows so each customer is in one partition, which makes the join cheaper.

## How it works

```diagram
{"name": "repartition-coalesce", "caption": "coalesce merges neighbouring partitions with no shuffle; repartition redistributes all rows through a shuffle.", "alt": "Five partitions merged into two by coalesce, and five partitions redistributed into three by repartition."}
```

- `coalesce(n)` merges adjacent partitions. It has a narrow dependency: no data crosses
  the network.
- `coalesce` cannot increase the partition count unless you pass `shuffle=True`.
- Merging is uneven: existing partitions keep their rows, so one output partition can be
  much larger than another.
- `repartition(n)` runs a full shuffle and spreads rows evenly.
- `repartition(n, "col")` hashes rows by column, so equal keys share a partition.
- `repartitionRangeBy` orders rows by range instead of hash.

## PySpark syntax

```python
df.coalesce(4)
df.coalesce(4, shuffle=True)      # allows increasing, uses a shuffle
df.repartition(8)
df.repartition(8, "customer_id")
df.repartition("customer_id")     # uses spark.sql.shuffle.partitions
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 3 | Creates a DataFrame with 1,000 rows and the default partition count. |
| 7 | Merges partitions into 2 without moving rows between executors. |
| 11 | Shuffles the rows into 8 roughly equal partitions. |
| 15 | Adds a key column and hashes rows by it into 4 partitions. |

## Sample input

```text
1,000 rows, default parallelism of the local session
```

## Expected output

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
- **Forgetting that coalesce can leave skew**: merged partitions keep their original
  sizes.
- **Repartitioning before a filter**: the filter removes most rows anyway. Filter first.
- **Repartitioning by a column with nulls**: all nulls land in one partition.
- **Assuming repartition sorts data**: it does not. Use `sortWithinPartitions` or
  `orderBy` if you need order.

## Performance tips

- Filter and aggregate first, then decide the partition count.
- Use `coalesce` for writing fewer files and `repartition` when you need even sizes or a
  key layout.
- Repartition by join keys when both sides are large.
- Let AQE coalesce shuffle partitions for you (`spark.sql.adaptive.enabled`).
- Measure partition sizes with `df.rdd.glom().map(len).collect()` on small data or the
  Spark UI on big data.

## Interview questions

1. Does `coalesce` shuffle data? Why not?
2. Why can `coalesce` produce skewed partitions?
3. When would you repartition by a column?
4. How does AQE change the partition count at runtime?
5. What happens to output file count when you coalesce before writing?

## Practice exercises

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

`coalesce` merges partitions cheaply but unevenly. `repartition` shuffles for even sizes
or a key-based layout. Choose based on whether you need balance or just fewer
partitions, and always shrink the data before reshaping it.

See also [repartition vs coalesce](../../cookbook.html#j-001) — to compare repartition against coalesce side by side.
