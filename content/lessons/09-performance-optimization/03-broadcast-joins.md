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

A **broadcast join** sends a small DataFrame to every executor. Each executor builds an in-memory hash table from it and joins the large DataFrame locally, partition by partition, with no shuffle of the large side.

## Example

A fact table of 2 billion orders (500 GB) joins a customer dimension of 2 million rows (80 MB). Broadcasting the dimension means every executor holds one copy and looks up each order by `customer_id`.

## How it works

```diagram
{"name": "broadcast-join", "caption": "The small table is copied to every executor, and each partition joins against its local copy.", "alt": "A small customers table broadcast to three executors that each join their orders partition locally."}
```

1. Spark collects the small side to the driver.
2. The driver broadcasts it to every executor.
3. Each executor builds a hash map keyed by the join column.
4. Each partition of the big side probes the map, with no shuffle.
5. The plan shows `BroadcastHashJoin`.

The small side must fit in driver and executor memory. `spark.sql.autoBroadcastJoinThreshold` (default 10 MB) controls automatic broadcast, and `spark.sql.broadcastTimeout` (default 300 seconds) controls how long the join waits.

## Code

The input is a 100,000-row orders DataFrame and a three-row customers DataFrame.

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

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-4 | Builds a large orders DataFrame keyed by `customer_id`, with an `amount` column. |
| 6-9 | Creates a tiny customers DataFrame. |
| 11 | Joins and forces the customers side to be broadcast. |
| 12 | Prints the plan; `BroadcastHashJoin` confirms the strategy. |
| 13 | Shows the first three joined rows. |

Expected output:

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

- **Broadcasting a table that is too large**: driver or executor `OutOfMemoryError`, or a broadcast timeout.
- **Broadcasting both sides**: defeats the purpose and doubles memory use.
- **Assuming a hint always wins**: Spark may ignore it if the side is clearly too big.
- **Forgetting that the small side is collected on the driver**: a 2 GB side can kill the driver.

## Practice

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

A broadcast join copies a small table to every executor and joins locally, removing the shuffle of the big side. Use it for dimensions and lookups, keep the small side small, and confirm the strategy in the explain plan.

See also [Broadcast a small table into a join](../../cookbook.html#j-004).
