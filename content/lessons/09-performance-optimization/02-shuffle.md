---
title: Shuffle
summary: Understand the expensive data movement between stages and how to reduce it.
minutes: 16
level: Intermediate
tags: [spark, performance, shuffle, stages, partitions]
---

## What is it?

A **shuffle** is the redistribution of rows across partitions during a wide transformation. Spark writes data to disk, transfers it over the network and reads it back in a new layout.

## Example

A shop has a billion orders spread over 200 partitions and runs `orders.groupBy("city").agg(F.sum("amount"))`. Each map task writes shuffle files grouped by city hash, and reduce tasks fetch their cities and compute the sums. If one city has half the orders, one reduce task does half the work: that is skew.

## How it works

```diagram
{"name": "shuffle", "caption": "Map tasks write shuffle files by key; reduce tasks fetch their keys, so rows with the same key meet in one partition.", "alt": "Two map-side partitions writing shuffled blocks that are fetched by three reduce-side partitions."}
```

1. **Map side**: each task writes records into buffers partitioned by key hash; buffers spill to disk when full.
2. **Reduce side**: each reduce task fetches its blocks from every map task.
3. **Merge and compute**: the reduce task combines the fetched records and runs the operation.
4. The shuffle boundary splits the job into **stages**.

`spark.sql.shuffle.partitions` (default 200) sets the number of reduce partitions for DataFrames and SQL.

## Code

The input is a four-row orders DataFrame.

```python
from pyspark.sql import functions as F

spark.conf.set("spark.sql.shuffle.partitions", "4")

orders = spark.createDataFrame(
    [(1, "US", 100.0), (2, "US", 50.0), (3, "IN", 75.0), (4, "DE", 20.0)],
    ["order_id", "country", "amount"],
)

totals = orders.groupBy("country").agg(F.sum("amount").alias("total"))
totals.explain()
totals.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3 | Sets 4 reduce partitions for the next shuffle. |
| 5-8 | Creates a small orders DataFrame. |
| 10 | Groups by country and sums amount; this needs a shuffle. |
| 11 | Prints the plan, where `Exchange` marks the shuffle. |
| 12 | Shows the aggregated totals. |

Expected output:

```output
+-------+-----+
|country|total|
+-------+-----+
|     US|150.0|
|     IN| 75.0|
|     DE| 20.0|
+-------+-----+

== Physical Plan ==
... HashAggregate ...
   +- Exchange hashpartitioning(country, 4)
      +- HashAggregate (partial sums)
         +- Scan ...
```

## Common mistakes

- **Leaving 200 shuffle partitions for a tiny dataset**: 200 tasks, most empty.
- **Shuffling before filtering**: filter first so less data moves.
- **Joining two big DataFrames without checking sizes**: broadcast the small one.
- **Using `groupByKey` on RDDs**: it shuffles all values; `reduceByKey` aggregates on the map side first.

## Practice

```quiz
{
  "question": "Which operation always requires a shuffle?",
  "options": ["filter", "select", "groupBy", "withColumn"],
  "answer": 2,
  "explanation": "groupBy must bring rows with the same key together, which requires redistributing data."
}
```

```exercise
{
  "title": "Shrink before shuffling",
  "prompt": "Filter orders to paid rows, then group by country and sum amount, using 4 shuffle partitions.",
  "starter": "spark.conf.set(...)\nresult = orders...",
  "solution": "spark.conf.set(\"spark.sql.shuffle.partitions\", \"4\")\nresult = orders.filter(\"status = 'paid'\").groupBy(\"country\").agg(F.sum(\"amount\").alias(\"total\"))\nresult.show()",
  "explanation": "Filtering first reduces the rows that cross the network during the groupBy shuffle."
}
```

## Summary

A shuffle moves rows between partitions for joins, aggregations and sorting. Filter early, broadcast small tables, aggregate partially, and size `spark.sql.shuffle.partitions` for the data.

See also [Tune shuffle partitions](../../cookbook.html#j-012).
