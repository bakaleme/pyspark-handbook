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

A **partition** is a chunk of a distributed dataset. Each partition is processed by one task, independently of the others. Use `df.rdd.getNumPartitions()` to inspect the count.

## Example

A book is split into chapters. One reader per chapter works in parallel, a chapter that is twice as long takes twice as long, and a one-chapter book allows only one reader.

## How it works

```diagram
{"name": "partitions", "caption": "One dataset is split into partitions, and each partition runs as a task in parallel.", "alt": "A dataset split into partitions processed by parallel tasks"}
```

Spark creates partitions from file blocks (often 128 MB), the count you pass to `spark.range` or `parallelize`, the default parallelism, or `spark.sql.shuffle.partitions` after a shuffle (default 200).

- `repartition(n)` performs a full shuffle and can increase or decrease partitions.
- `coalesce(n)` merges adjacent partitions without a full shuffle and cannot increase the count efficiently.

## Code

```python
df = spark.range(1000, numPartitions=4)
print(df.rdd.getNumPartitions())
small = df.coalesce(2)
print(small.rdd.getNumPartitions())
wide = df.repartition(8)
print(wide.rdd.getNumPartitions())
```

| Line | What it does |
| --- | --- |
| 1 | Creates 1000 rows explicitly split into 4 partitions. |
| 2 | Prints 4. |
| 3 | Merges down to 2 partitions without a full shuffle. |
| 4 | Prints 2. |
| 5 | Reshuffles the data into 8 partitions. |
| 6 | Prints 8. |

Expected output:

```output
4
2
8
```

## Common mistakes

- **Using `coalesce` to increase partitions.** It usually returns the same count.
- **Leaving the default 200 shuffle partitions on tiny data.** That creates 200 tiny tasks.
- **Repartitioning without a reason.** It shuffles everything.
- **Forgetting skew.** One partition can dominate runtime even with many partitions.

## Practice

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

Partitions are the chunks of data that become parallel tasks. Repartition shuffles and can change the count either way; coalesce only merges. Good partition sizing and even data distribution are the foundation of Spark performance.

See also [repartition vs coalesce](../09-performance-optimization/repartition-vs-coalesce.html) — for changing partition counts on purpose.
