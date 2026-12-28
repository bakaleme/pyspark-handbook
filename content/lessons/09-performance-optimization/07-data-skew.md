---
title: Data Skew
summary: Spot and fix the hot keys that make a few tasks do most of the work.
minutes: 16
level: Advanced
tags: [spark, performance, skew, shuffle, joins, salting]
video: data-skew
videoCaption: "A groupBy sends each key to one task"
chapters:
  - { time: 0, label: "A groupBy sends each key to one task" }
  - { time: 4, label: "One key holds most of the rows" }
  - { time: 10, label: "Three tasks get small keys and finish fast" }
  - { time: 16, label: "The task with user_42 becomes the straggler" }
  - { time: 24, label: "Salting adds a random suffix to the hot key" }
  - { time: 30, label: "Now its rows are split across all four tasks" }
  - { time: 36, label: "Every task finishes at about the same time" }
  - { time: 42, label: "Skew" }
---

## What is it?

**Data skew** means some partitions hold far more rows than others. A few tasks take minutes while hundreds finish in seconds, and the stage waits for the slowest task.

## Example

A marketplace joins orders with customers on `customer_id`, and one giant seller has 40% of all orders. After the shuffle, one partition gets 40 million rows while the rest get a few thousand, and that task spills to disk or fails with an out-of-memory error.

## How it works

```diagram
{"name": "shuffle", "caption": "Hash partitioning sends all rows of one key to one reduce partition, so a hot key overloads a single task.", "alt": "Shuffle blocks where one reduce partition receives most of the data from every map task."}
```

- `hash(key) % numPartitions` decides where a key goes, so one key always maps to one partition.
- A hot key, or a flood of null keys, overloads that partition; aggregations and joins both suffer.
- The Spark UI shows it as one task with huge shuffle read and a long duration.
- AQE can split skewed partitions automatically (`skewJoin.enabled`).
- Spark 4.3 can spread NULL join keys for outer and left anti joins with `spark.sql.shuffle.spreadNullJoinKeys.enabled=true` (opt-in).

## Code

The input is a 53,000-row orders DataFrame with one hot customer and a four-row customer table.

```python
from pyspark.sql import functions as F

big = spark.createDataFrame(
    [(1, "a")] * 1000 + [(2, "b")] * 1000 + [(3, "c")] * 1000 + [(4, "d")] * 50000,
    ["customer_id", "order_id"],
)
small = spark.createDataFrame(
    [(1, "Ada"), (2, "Linus"), (3, "Grace"), (4, "Giant Seller")],
    ["customer_id", "name"],
)

# 1. see the hot key
big.groupBy("customer_id").count().orderBy(F.col("count").desc()).show()

# 2. broadcast the small side: no shuffle of the big side, no skew
joined = big.join(F.broadcast(small), "customer_id")
joined.groupBy("customer_id").count().show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-6 | Builds a 53,000-row DataFrame with one hot customer. |
| 7-10 | Builds the 4-row customer lookup table. |
| 12-13 | Counts rows per key and shows the largest keys first. |
| 15-16 | Joins with the small side broadcast, so the big side is not shuffled. |
| 17 | Verifies the row counts after the join. |

Expected output:

```output
+-----------+-----+
|customer_id|count|
+-----------+-----+
|          4|50000|
|          1| 1000|
|          2| 1000|
|          3| 1000|
+-----------+-----+
```

## Common mistakes

- **Ignoring null join keys**: every null goes to one partition. Filter them or handle them separately.
- **Adding more partitions**: the hot key still goes to one partition.
- **Salting every key**: it multiplies the work. Salt only the hot keys.
- **Broadcasting a side that is not small**: memory problems replace skew problems.

## Practice

```quiz
{
  "question": "One customer has 40% of all orders. What is the most direct fix for a join on customer_id?",
  "options": ["Increase shuffle partitions", "Broadcast the customer table", "Cache the orders", "Use coalesce(1)"],
  "answer": 1,
  "explanation": "Broadcasting the small customer side removes the shuffle of orders, so the hot key no longer overloads one task."
}
```

```exercise
{
  "title": "Find the hot key",
  "prompt": "Show the 5 largest customer_id groups in big.",
  "starter": "big.groupBy(...)...",
  "solution": "big.groupBy(\"customer_id\").count().orderBy(F.col(\"count\").desc()).show(5)",
  "explanation": "The count per key exposes skew before you choose a fix."
}
```

## Summary

Skew concentrates work in a few partitions and makes a stage wait for the slowest task. Measure key sizes, then broadcast small sides, salt hot keys, filter nulls and enable AQE skew handling. More partitions alone do not fix a hot key.

See also [Mitigate data skew by salting a key](../../cookbook.html#j-007).
