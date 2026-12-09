---
title: Join Optimization
summary: "Help Spark choose a cheap strategy: broadcast, filter and handle skew."
minutes: 13
level: Intermediate
tags: [pyspark, joins, performance, broadcast]
---

## What is it?

Join optimization is about making a join move as little data as possible. The main tools:

- **Broadcast hash join**: copy a small table to every executor, no shuffle of the big table.
- **Sort-merge join**: shuffle both sides by key, then merge sorted streams.
- **Shuffle hash join**: shuffle both sides, build a hash table per partition.
- Hints, filtering, key alignment and skew handling.

```python
orders.join(F.broadcast(customers), "customer_id", "left")
```

## Why do we need it?

Joins are the most expensive common operation. A bad strategy moves terabytes across the network. A good one can cut a job from hours to minutes. The same query can be fast or slow depending on which side is broadcast, how many rows survive the filter, and whether one key is ten times bigger than the rest.

## A simple real-world example

A company joins billions of orders with a customer dimension of a few thousand rows. Broadcasting the customers is obvious: each executor gets a small copy and the orders never move. The reverse choice would shuffle the huge orders table for no reason.

## How it works

```diagram
{"name": "broadcast-join", "caption": "Broadcast: the small table goes to every executor, the big table stays put.", "alt": "Small dimension table copied to each executor, joined locally with big table partitions"}
```

Spark picks a strategy from statistics and configuration:

- If one side is below `spark.sql.autoBroadcastJoinThreshold` (10 MB by default), it broadcasts that side.
- Otherwise it usually sorts and merges both sides after a shuffle.
- Adaptive Query Execution (AQE, on by default in Spark 4) can switch to a broadcast join at runtime when it sees a side is small, coalesce shuffle partitions, and split skewed partitions.


Hints change the decision:

```python
F.broadcast(small_df)          # API hint
# or SQL: /*+ BROADCAST(customers) */
```

Only hint when you know the sizes. Broadcasting a big table can crash executors.

## PySpark syntax

```python
from pyspark.sql import functions as F

orders.join(F.broadcast(customers), "customer_id", "left")
orders.join(customers.hint("broadcast"), "customer_id")
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "20m")
orders.join(customers, "customer_id").explain(True)   # inspect the plan
```

Other useful settings:

```python
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three orders. |
| 7-10 | Creates the small customer dimension. |
| 11 | Joins, hinting that customers should be broadcast, and keeps all orders. |
| 12 | Shows the enriched rows. |

## Sample input

```text
orders (large in production)     customers (small dimension)
order_id | customer_id | amount customer_id | name | city
O-1      | 7           | 59.9   7           | Ada  | Lagos
O-2      | 3           | 120.0  3           | Bola | Abuja
O-3      | 99          | 20.0   5           | Chen | Lagos
```

## Expected output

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

- **Broadcasting a table that is not small** → out-of-memory errors on the driver or executors.
- **Hinting blindly** instead of checking the plan and sizes.
- **Joining on mismatched types** (`int` vs `string`), which forces casts and can block optimization.
- **Filtering after the join** instead of before it.
- **Joining two huge tables on a skewed key** without handling the hot key.
- **Ignoring the plan**: `explain()` is the first debugging tool.
- **Assuming row count equals size**: wide rows make a 1-million-row table much larger than 10 MB.

## Performance tips

- Broadcast only small dimensions.
- Filter and select before joining.
- Keep keys native and identically typed.
- Bucket or pre-partition tables on frequent join keys.
- Enable AQE and skew join handling.
- Split a hot key or salt it when AQE cannot cope.
- Cache a dimension reused by many joins.
- Prefer semi/anti joins when you only need existence.

## Interview questions

1. What is a broadcast join and when does Spark use one?
2. What is the risk of broadcasting?
3. What is a sort-merge join?
4. What is data skew, and how do you fix it?
5. How does AQE improve joins?
6. How do you check which join strategy Spark chose?

## Practice exercises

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

Join optimization means moving less data. Broadcast small dimensions, filter early, align key types, watch for skew, and verify the chosen strategy in the plan. AQE helps, but it cannot fix a badly shaped join on its own.

See also [Broadcast a small table into a join](../../cookbook.html#j-004) — to broadcast a small table into a faster join.
