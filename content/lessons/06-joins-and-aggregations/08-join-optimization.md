---
title: Join Optimization
summary: "Help Spark choose a cheap strategy: broadcast, filter and handle skew."
minutes: 13
level: Intermediate
tags: [pyspark, joins, performance, broadcast]
---

## What is it?

Join optimization means making a join move as little data as possible. The main tools are a **broadcast hash join** (copy a small table to every executor, so the big table is not shuffled), a **sort-merge join** (shuffle both sides by key, then merge sorted streams), a **shuffle hash join** (shuffle both sides, build a hash table per partition), plus hints, filtering, key alignment and skew handling.

## Example

A company joins billions of orders with a customer dimension of a few thousand rows. Broadcasting the customers lets each executor join locally while the orders never move. The reverse choice would shuffle the huge orders table for no reason.

## How it works

```diagram
{"name": "broadcast-join", "caption": "Broadcast: the small table goes to every executor, the big table stays put.", "alt": "Small dimension table copied to each executor, joined locally with big table partitions"}
```

- If one side is below `spark.sql.autoBroadcastJoinThreshold` (10 MB by default), Spark broadcasts that side.
- Otherwise it usually shuffles and sorts both sides, then merges them.
- Adaptive Query Execution (AQE, on by default in Spark 4) can switch to a broadcast join at runtime, coalesce shuffle partitions and split skewed partitions.
- Hints such as `F.broadcast(small_df)` or SQL `/*+ BROADCAST(customers) */` override the decision. Only hint when you know the sizes; broadcasting a big table can crash executors.

## Code

Input: three orders and a small customer dimension, joined on `customer_id`.

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", 7, 59.9), ("O-2", 3, 120.0), ("O-3", 99, 20.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [(7, "Ada", "Lagos"), (3, "Bola", "Abuja"), (5, "Chen", "Lagos")],
    ["customer_id", "name", "city"],
)
enriched = orders.join(F.broadcast(customers), "customer_id", "left")
enriched.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three orders. |
| 7-10 | Creates the small customer dimension. |
| 11 | Joins, hinting that customers should be broadcast, and keeps all orders. |
| 12 | Shows the enriched rows. |

Expected output:

```output
+-----------+--------+------+----+-----+
|customer_id|order_id|amount|name| city|
+-----------+--------+------+----+-----+
|          7|     O-1|  59.9| Ada|Lagos|
|          3|     O-2| 120.0|Bola|Abuja|
|         99|     O-3|  20.0|null| null|
+-----------+--------+------+----+-----+
```

## Common mistakes

- **Broadcasting a table that is not small.** This causes out-of-memory errors on the driver or executors.
- **Hinting blindly.** Check sizes and the plan with `explain()` first.
- **Joining on mismatched types** such as `int` and `string`. This forces casts and can block optimization.
- **Filtering after the join.** Filter and select before joining instead.

## Practice

```quiz
{
  "question": "You join a 2 TB fact table to a 5 MB dimension table. Which strategy is usually best?",
  "options": ["Broadcast the fact table", "Broadcast the dimension table", "Cross join", "Sort both sides with no broadcast"],
  "answer": 1,
  "explanation": "The dimension is tiny, so copying it to each executor avoids shuffling the 2 TB fact table."
}
```

```exercise
{
  "title": "Hint a dimension join",
  "prompt": "Rewrite transactions.join(customers, \"customer_id\") so customers is broadcast.",
  "starter": "from pyspark.sql import functions as F\n\nresult = transactions",
  "solution": "from pyspark.sql import functions as F\n\nresult = transactions.join(F.broadcast(customers), \"customer_id\")",
  "explanation": "F.broadcast wraps the small side, telling Spark to copy it instead of shuffling both sides."
}
```

## Summary

Join optimization means moving less data: broadcast small dimensions, filter early, align key types, watch for skew and verify the chosen strategy in the plan. AQE helps, but it cannot fix a badly shaped join on its own.

See also [Broadcast a small table into a join](../../cookbook.html#j-004) — to broadcast a small table into a faster join.
