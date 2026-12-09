---
title: Broadcast Joins
summary: Replicate a small table to every executor and join without shuffling the large one.
minutes: 15
level: Intermediate
tags: [spark, performance, joins, broadcast, shuffle]
video: broadcast-join
videoCaption: "The small table is copied to every executor so the big table is not shuffled."
chapters:
  - { time: 0, label: "A broadcast join avoids shuffling the big ta…" }
  - { time: 5, label: "The big table is already split into partitions" }
  - { time: 10, label: "The small table is copied to every executor" }
  - { time: 17, label: "Each executor joins its partition locally" }
  - { time: 24, label: "No rows move between executors" }
  - { time: 31, label: "Broadcasting trades a tiny copy for a big sh…" }
  - { time: 38, label: "Use it when the small side fits in executor…" }
---

## What is it?

A **broadcast join** sends a small DataFrame to every executor. Each executor builds an
in-memory hash table from it, and the large DataFrame is joined locally, partition by
partition.

```python
from pyspark.sql.functions import broadcast
result = orders.join(broadcast(customers), "customer_id")
```

No shuffle of the large side is needed.

## Why do we need it?

A normal sort-merge join shuffles both sides. If one side is small, that shuffle is
wasted work. Broadcasting the small side turns the join into a map-side operation:
cheaper, faster and often less memory overall.

This is the most common join optimization in Spark.

## A simple real-world example

A fact table of 2 billion orders (500 GB) joins a customer dimension of 2 million rows
(80 MB). Shuffling the dimension is unnecessary. Broadcast it: every executor holds one
copy and looks up each order by `customer_id`.

## How it works

```diagram
{"name": "broadcast-join", "caption": "The small table is copied to every executor, and each partition joins against its local copy.", "alt": "A small customers table broadcast to three executors that each join their orders partition locally."}
```

1. Spark collects the small side to the driver.
2. The driver broadcasts it to every executor.
3. Each executor builds a hash map keyed by the join column.
4. Each partition of the big side probes the map, with no shuffle.
5. The plan shows `BroadcastHashJoin`.

Limits:

- The small side must fit in driver and executor memory.
- `spark.sql.autoBroadcastJoinThreshold` (default 10 MB) controls automatic broadcast.
- `spark.sql.broadcastTimeout` (default 300 s) controls how long the join waits.

## PySpark syntax

```python
from pyspark.sql.functions import broadcast

orders.join(broadcast(customers), "customer_id")
orders.join(customers.hint("broadcast"), "customer_id")

spark.conf.set("spark.sql.autoBroadcastJoinThreshold", 50 * 1024 * 1024)
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.range(0, 100000).withColumnRenamed("id", "customer_id") \
    .withColumn("amount", (F.col("customer_id") % 100).cast("double"))

customers = spark.createDataFrame(
    [(0, "Ada", "US"), (1, "Linus", "FI"), (2, "Grace", "US")],
    ["customer_id", "name", "country"],
)

joined = orders.join(F.broadcast(customers), "customer_id")
joined.explain()
joined.show(3)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 3 | Builds a large orders DataFrame keyed by `customer_id`. |
| 4 | Adds an `amount` column derived from `customer_id`. |
| 6 | Starts building a tiny customers DataFrame. |
| 11 | Joins and forces the customers side to be broadcast. |
| 12 | Prints the plan; `BroadcastHashJoin` confirms the strategy. |

## Sample input

```text
orders (100,000 rows)
customer_id | amount
0           | 0.0
1           | 1.0
...

customers (3 rows)
customer_id | name  | country
0           | Ada   | US
1           | Linus | FI
2           | Grace | US
```

## Expected output

```output
== Physical Plan ==
... BroadcastHashJoin [customer_id], [customer_id], Inner, BuildRight
   :- ... Scan orders
   +- BroadcastExchange ...
      +- ... Scan customers

+-----------+------+-------+-------+
|customer_id|amount|   name|country|
+-----------+------+-------+-------+
|          0|   0.0|    Ada|     US|
|          1|   1.0|  Linus|     FI|
|          2|   2.0|  Grace|     US|
+-----------+------+-------+-------+
```

## Common mistakes

- **Broadcasting a table that is too large**: driver or executor `OutOfMemoryError`, or a
  broadcast timeout.
- **Broadcasting both sides**: defeats the purpose and doubles memory use.
- **Assuming a hint always wins**: Spark may ignore it if the side is clearly too big.
- **Forgetting that the small side is collected on the driver**: a 2 GB side can kill the
  driver.
- **Non-equi joins**: they fall back to a broadcast nested loop, which is much slower.
- **Not updating statistics**: the automatic threshold depends on estimated size.

## Performance tips

- Broadcast dimension tables, lookup maps and filtered small tables.
- Keep the broadcast side well under 100 MB.
- Filter the small side before broadcasting.
- Cache the small DataFrame if it is reused.
- Check `explain()` for `BroadcastHashJoin` and `BroadcastExchange`.
- Raise `autoBroadcastJoinThreshold` only when you know the side fits.

## Interview questions

1. How does a broadcast join avoid a shuffle?
2. What is the default `autoBroadcastJoinThreshold`?
3. What happens if the broadcast side is too big?
4. How do you force a broadcast join?
5. Why can a non-equi join be slow even with a broadcast?

## Practice exercises

```quiz
{
  "question": "Which side should be broadcast in a join?",
  "options": ["The larger side", "The smaller side", "Both sides", "Neither side"],
  "answer": 1,
  "explanation": "The small side is copied to every executor and held in memory, so it must fit."
}
```

```exercise
{
  "title": "Force a broadcast join",
  "prompt": "Join orders with the small customers DataFrame and force customers to be broadcast.",
  "starter": "joined = orders.join(...)",
  "solution": "from pyspark.sql.functions import broadcast\njoined = orders.join(broadcast(customers), \"customer_id\")\njoined.explain()",
  "explanation": "broadcast() marks the customers side for replication, producing a BroadcastHashJoin."
}
```

## Summary

A broadcast join copies a small table to every executor and joins locally, removing the
shuffle of the big side. Use it for dimensions and lookups, keep the small side small,
and confirm the strategy in the explain plan.

See also [Broadcast a small table into a join](../../cookbook.html#j-004) — to broadcast a small lookup table into a join.
