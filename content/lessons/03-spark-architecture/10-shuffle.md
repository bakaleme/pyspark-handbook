---
title: Shuffle
summary: Follow data as it is repartitioned across the network for wide operations, and learn to make it cheaper.
minutes: 15
level: Beginner
tags: [spark, shuffle, performance, partitions]
video: shuffle
videoCaption: "Rows with the same key travel across the network to one reducer."
chapters:
  - { time: 0, label: "A shuffle moves rows between tasks, grouped…" }
  - { time: 6, label: "Each map task writes rows for every reduce p…" }
  - { time: 11, label: "Rows with the same key must land in the same…" }
  - { time: 16, label: "Every row crosses the network" }
  - { time: 22, label: "The reduce side receives, sorts and merges i…" }
  - { time: 27, label: "Shuffle cost" }
  - { time: 33, label: "Pre-aggregate and tune partitions to keep th…" }
  - { time: 39, label: "Wide transformations like groupBy and join p…" }
---

## What is it?

A **shuffle** is the redistribution of data across partitions. Rows are grouped by a key so
that all rows with the same key land in the same output partition.

```text
before shuffle:  [a,b] [c,a] [b,c]
after shuffle:   [a,a] [b,b] [c,c]
```

## Why do we need it?

`groupBy`, joins, `distinct` and `orderBy` cannot produce correct results from independent
partitions alone. They need related rows together. The shuffle is the mechanism that makes
this possible, and it is usually the most expensive step in a Spark job: it writes to disk,
crosses the network and creates a stage barrier.

## A simple real-world example

Sorting mail by ZIP code:

- each mail carrier collects letters (map side),
- letters are sent to sorting centers by destination (shuffle),
- each center bundles its own ZIP codes (reduce side).

No center can finish until the letters arrive.

## How it works

1. **Map side**: each task writes shuffle blocks, grouped by target partition.
2. **Reduce side**: each task fetches its blocks from the map outputs.
3. Data is serialized, often compressed, and may spill to disk.
4. The next stage can start only when the shuffle dependencies are ready.

```diagram
{"name": "shuffle", "caption": "Map tasks write blocks by target partition; reduce tasks fetch their blocks before continuing.", "alt": "Data blocks being written and fetched across partitions during a shuffle"}
```

Key settings:

| Setting | Meaning |
| --- | --- |
| `spark.sql.shuffle.partitions` | partitions after a SQL shuffle (default 200) |
| `spark.sql.adaptive.enabled` | lets AQE coalesce shuffle partitions |
| `spark.sql.adaptive.skewJoin.enabled` | splits skewed join partitions |
| `spark.shuffle.compress` | compress shuffle output |

A shuffle has three costs: serialization, disk I/O and network transfer. Skew makes it
worse because one reduce task gets most of the data.

## PySpark syntax

```python
spark.conf.set("spark.sql.shuffle.partitions", "8")
df = spark.read.parquet("data/orders/")
counts = df.groupBy("status").count()
counts.explain(True)   # look for Exchange
```

## Commonly used code

```python
spark.conf.set("spark.sql.shuffle.partitions", "8")
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
counts = orders.groupBy("status").count()
counts.explain(True)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Sets the shuffle partition count to 8 for this session. |
| 2 | Reads orders. |
| 3 | Builds the grouped count, which requires an exchange. |
| 4 | Prints the plan; the Exchange node marks the shuffle. |

## Sample input

```text
order_id,status
1,paid
2,paid
3,pending
```

## Expected output

```output
== Physical Plan ==
*(2) HashAggregate(keys=[status], functions=[count(1)])
+- Exchange hashpartitioning(status, 8)
   +- *(1) HashAggregate(keys=[status], functions=[partial_count(1)])
      +- FileScan csv ...
```

## Common mistakes

- **Leaving 200 shuffle partitions on small data**: 200 tiny tasks.
- **Setting too few partitions on large data**: huge tasks spill and fail.
- **Shuffling full rows when only a few columns are needed**.
- **Repeated shuffles from repeated actions**: cache the shuffled result.
- **Ignoring skew**: one key with millions of rows stalls the whole stage.

## Performance tips

- Filter and select before the shuffle.
- Prefer broadcast joins for small tables.
- Let AQE size shuffle partitions when possible.
- Use `repartition("key")` before multiple operations on the same key to shuffle once.
- Salt hot keys, or enable skew join handling, when one key dominates.
- Give executors enough memory and disk for shuffle spills.

## Interview questions

1. Why does `groupBy` require a shuffle?
2. What happens on the map side versus the reduce side?
3. What does `spark.sql.shuffle.partitions` control?
4. How does AQE reduce shuffle cost?
5. What is shuffle skew, and how do you mitigate it?

## Practice exercises

```quiz
{
  "question": "Which operation always requires a shuffle?",
  "options": ["filter", "select", "groupBy", "withColumn"],
  "answer": 2,
  "explanation": "groupBy needs all rows for a key in one partition, so it exchanges data. The others are narrow."
}
```

```exercise
{
  "title": "Tune shuffle partitions",
  "prompt": "Set shuffle partitions to 4, group orders by status and count, then show the plan.",
  "starter": "spark.conf.set(\"spark.sql.shuffle.partitions\", \"4\")\norders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# group, count, explain",
  "solution": "spark.conf.set(\"spark.sql.shuffle.partitions\", \"4\")\norders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\ncounts = orders.groupBy(\"status\").count()\ncounts.explain(True)",
  "explanation": "The Exchange line should show 4 partitions. Fewer partitions means fewer, larger reduce tasks."
}
```

## Summary

A shuffle moves rows between partitions for wide operations. It costs serialization, disk
and network, and it creates a stage boundary. Reduce what you shuffle, size the partitions
for your data, handle skew, and let AQE help. Most Spark tuning is shuffle tuning.

See also [Shuffle](../09-performance-optimization/shuffle.html) — for tuning shuffle in production jobs.
