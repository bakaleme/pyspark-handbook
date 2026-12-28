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

A **shuffle** is the redistribution of data across partitions. Rows are grouped by a key so that all rows with the same key land in the same output partition.

## Example

Sorting mail by ZIP code: carriers collect letters, sorting centers receive them by destination, and each center bundles its own ZIP codes. No center finishes until the letters arrive.

## How it works

```diagram
{"name": "shuffle", "caption": "Map tasks write blocks by target partition; reduce tasks fetch their blocks before continuing.", "alt": "Data blocks being written and fetched across partitions during a shuffle"}
```

1. **Map side**: each task writes shuffle blocks, grouped by target partition.
2. **Reduce side**: each task fetches its blocks from the map outputs.
3. Data is serialized, often compressed, and may spill to disk.
4. The next stage starts only when the shuffle dependencies are ready.

| Setting | Meaning |
| --- | --- |
| `spark.sql.shuffle.partitions` | partitions after a SQL shuffle (default 200) |
| `spark.sql.adaptive.enabled` | lets AQE coalesce shuffle partitions |
| `spark.sql.adaptive.skewJoin.enabled` | splits skewed join partitions |
| `spark.shuffle.compress` | compress shuffle output |

A shuffle has three costs: serialization, disk I/O and network transfer. Skew makes it worse because one reduce task gets most of the data.

## Code

Input: `data/orders.csv` with columns `order_id` and `status`.

```python
spark.conf.set("spark.sql.shuffle.partitions", "8")
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
counts = orders.groupBy("status").count()
counts.explain(True)
```

| Line | What it does |
| --- | --- |
| 1 | Sets the shuffle partition count to 8 for this session. |
| 2 | Reads orders. |
| 3 | Builds the grouped count, which requires an exchange. |
| 4 | Prints the plan; the Exchange node marks the shuffle. |

Expected output:

```output
== Physical Plan ==
*(2) HashAggregate(keys=[status], functions=[count(1)])
+- Exchange hashpartitioning(status, 8)
   +- *(1) HashAggregate(keys=[status], functions=[partial_count(1)])
      +- FileScan csv ...
```

## Common mistakes

- **Leaving 200 shuffle partitions on small data.** That creates 200 tiny tasks.
- **Setting too few partitions on large data.** Huge tasks spill and fail.
- **Shuffling full rows when only a few columns are needed.**
- **Ignoring skew.** One key with millions of rows stalls the whole stage.

## Practice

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

A shuffle moves rows between partitions for wide operations. It costs serialization, disk and network, and it creates a stage boundary. Reduce what you shuffle, size the partitions for your data, handle skew, and let AQE help.

See also [Shuffle](../09-performance-optimization/shuffle.html) — for tuning shuffle in production jobs.
