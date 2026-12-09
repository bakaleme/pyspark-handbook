---
title: Partitions
summary: Learn how Spark splits data into independent chunks, and how partition count shapes performance.
minutes: 14
level: Beginner
tags: [spark, partitions, parallelism, performance]
video: partitions
videoCaption: "One dataset is too big for one machine"
chapters:
  - { time: 0, label: "One dataset is too big for one machine" }
  - { time: 5, label: "Spark splits it into partitions" }
  - { time: 12, label: "Each partition is a small, independent chunk" }
  - { time: 18, label: "Each partition is processed by one task" }
  - { time: 26, label: "Tasks run in parallel across cores and execu…" }
  - { time: 40, label: "More partitions mean more parallelism" }
---

## What is it?

A **partition** is a chunk of a distributed dataset. Each partition is processed by one
task, independently of the others.

```python
df.rdd.getNumPartitions()   # how many chunks?
```

## Why do we need it?

Partitions are the unit of parallelism. One partition means one task, no matter how many
cores you have. Too few partitions wastes the cluster; too many creates scheduling
overhead and tiny files. Partition layout also decides how much data moves during a shuffle
and how well partition pruning can skip files.

## A simple real-world example

A book is split into chapters:

- one reader per chapter can work in parallel,
- a chapter that is twice as long takes twice as long (skew),
- if there is only one chapter, only one reader can work.

Data partitions behave the same way.

## How it works

Spark creates partitions from:

- **file sources**: roughly one partition per file block (often 128 MB),
- **`spark.range` / `parallelize`**: the count you pass or the default parallelism,
- **shuffles**: `spark.sql.shuffle.partitions` (default 200),
- **explicit calls**: `repartition(n)`, `coalesce(n)`, `repartition("column")`.

```diagram
{"name": "partitions", "caption": "One dataset is split into partitions, and each partition runs as a task in parallel.", "alt": "A dataset split into partitions processed by parallel tasks"}
```

Two rules of thumb:

- `repartition(n)` performs a full shuffle and can increase or decrease partitions.
- `coalesce(n)` merges adjacent partitions without a full shuffle; it cannot increase the
  count efficiently.

## PySpark syntax

```python
df = spark.read.parquet("data/orders/")
print(df.rdd.getNumPartitions())

df.repartition(16).write.parquet("out/orders_16")
df.coalesce(2).write.parquet("out/orders_2")
spark.conf.set("spark.sql.shuffle.partitions", "8")
```

## Commonly used code

```python
df = spark.range(1000, numPartitions=4)
print(df.rdd.getNumPartitions())
small = df.coalesce(2)
print(small.rdd.getNumPartitions())
wide = df.repartition(8)
print(wide.rdd.getNumPartitions())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates 1000 rows explicitly split into 4 partitions. |
| 2 | Prints 4. |
| 3 | Merges down to 2 partitions without a full shuffle. |
| 4 | Prints 2. |
| 5 | Reshuffles the data into 8 partitions. |
| 6 | Prints 8. |

## Sample input

```text
1000 rows, starting with 4 partitions
```

## Expected output

```output
4
2
8
```

## Common mistakes

- **Using `coalesce` to increase partitions**: it usually returns the same count.
- **Leaving the default 200 shuffle partitions on tiny data**: 200 tiny tasks.
- **Creating thousands of small files**: one file per partition per write.
- **Repartitioning without a reason**: it shuffles everything.
- **Forgetting skew**: one partition can dominate runtime even with many partitions.

## Performance tips

- Aim for partitions around 100–200 MB each.
- Repartition by a column you filter or join on to improve locality.
- Use AQE to coalesce shuffle partitions automatically.
- Coalesce before writing if you want fewer output files.
- Check `spark_partition_id()` counts to spot skew.

## Interview questions

1. What is a partition in Spark?
2. How does partition count affect parallelism?
3. What is the difference between `repartition` and `coalesce`?
4. Where does `spark.sql.shuffle.partitions` apply?
5. How do you detect data skew by partition?

## Practice exercises

```quiz
{
  "question": "Which call can only reduce the number of partitions without a full shuffle?",
  "options": ["repartition", "coalesce", "groupBy", "orderBy"],
  "answer": 1,
  "explanation": "coalesce merges adjacent partitions. repartition performs a shuffle and can set any count."
}
```

```exercise
{
  "title": "Repartition and inspect",
  "prompt": "Create a 1000-row DataFrame with 4 partitions, repartition it to 16, and print the new count.",
  "starter": "df = spark.range(1000, numPartitions=4)\n# repartition to 16 and print",
  "solution": "df = spark.range(1000, numPartitions=4)\nwide = df.repartition(16)\nprint(wide.rdd.getNumPartitions())",
  "explanation": "repartition shuffles the rows into 16 new partitions, so the printed count is 16."
}
```

## Summary

Partitions are the chunks of data that become parallel tasks. File blocks, shuffles and
explicit calls set their number. Repartition shuffles and can change the count either way;
coalesce only merges. Good partition sizing and even data distribution are the foundation
of Spark performance.

See also [repartition vs coalesce](../09-performance-optimization/repartition-vs-coalesce.html) — for changing partition counts on purpose.
