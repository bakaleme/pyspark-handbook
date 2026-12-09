---
title: Shuffle
summary: Understand the expensive data movement between stages and how to reduce it.
minutes: 16
level: Intermediate
tags: [spark, performance, shuffle, stages, partitions]
---

## What is it?

A **shuffle** is the redistribution of rows across partitions during a **wide
transformation**. Spark writes the data to disk, transfers it over the network, and reads
it back in a new layout.

```python
df.groupBy("city").count()   # rows for the same city must meet
df.join(other, "id")         # matching ids must meet
df.distinct()                # duplicates must meet
df.orderBy("amount")         # global order needs all rows
```

## Why do we need it?

Some operations cannot be done inside one partition. To count per city, every row for a
city must be handled by the same task. To join on `id`, both rows with the same `id` must
be in the same place.

The shuffle makes that possible. It is also usually the slowest part of a Spark job:
serialization, disk writes, network transfer, deserialization.

## A simple real-world example

A shop has one billion orders spread over 200 partitions. You run:

```python
orders.groupBy("city").agg(F.sum("amount"))
```

Each of the 200 map tasks writes a shuffle file grouped by city hash. Reduce tasks fetch
their cities, merge the rows and compute the sums. If one city has half the orders, one
reduce task does half the work: that is skew.

## How it works

```diagram
{"name": "shuffle", "caption": "Map tasks write shuffle files by key; reduce tasks fetch their keys, so rows with the same key meet in one partition.", "alt": "Two map-side partitions writing shuffled blocks that are fetched by three reduce-side partitions."}
```

1. **Map side**: each task writes records into buffers, partitioned by key hash. Buffers
   spill to disk when full.
2. **Reduce side**: each reduce task fetches its blocks from every map task.
3. **Merge and compute**: the reduce task combines the fetched records and runs the
   operation.
4. The shuffle boundary splits the job into **stages**.

Relevant settings:

- `spark.sql.shuffle.partitions` (default 200) - reduce partitions for SQL/DataFrame.
- `spark.shuffle.compress` (default true) - compress shuffle blocks.
- `spark.reducer.maxSizeInFlight` - fetch size per reduce task.
- `spark.local.dir` - where shuffle files go.

## PySpark syntax

```python
spark.conf.set("spark.sql.shuffle.partitions", "8")
spark.conf.set("spark.sql.adaptive.enabled", "true")

df.groupBy("city").agg(F.sum("amount"))
df.join(other, "customer_id")
df.repartition(8, "customer_id")
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 3 | Sets 4 reduce partitions for the next shuffle. |
| 10 | Groups by country and sums amount; this needs a shuffle. |
| 11 | Prints the plan, where `Exchange` marks the shuffle. |
| 12 | Shows the aggregated totals. |

## Sample input

```text
order_id | country | amount
1        | US      | 100.0
2        | US      | 50.0
3        | IN      | 75.0
4        | DE      | 20.0
```

## Expected output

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
- **Using `groupByKey` on RDDs**: it shuffles all values. `reduceByKey` aggregates on
  the map side first.
- **Ignoring spill and skew in the UI**: they point to memory and key imbalance problems.
- **Chaining many wide operations**: each one is another shuffle. Combine them.

## Performance tips

- Filter and select before a shuffle.
- Broadcast small joins instead of shuffling the big side.
- Let AQE coalesce shuffle partitions and handle skew.
- Prefer partial aggregation (`reduceByKey`, `sum`) over collecting all values.
- Increase `spark.sql.shuffle.partitions` for very large shuffles and decrease it for
  small ones. Target roughly 100-200 MB per reduce partition.
- Watch shuffle read/write sizes and spill in the Spark UI.

## Interview questions

1. What is a shuffle and why is it expensive?
2. Which transformations trigger a shuffle?
3. How does a shuffle boundary relate to stages?
4. What does `spark.sql.shuffle.partitions` control?
5. How can AQE reduce the cost of a shuffle?

## Practice exercises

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

A shuffle moves rows between partitions for joins, aggregations and sorting. It is the
main cost in most Spark jobs. Filter early, broadcast small tables, aggregate partially,
and size shuffle partitions for the data.

See also [Tune shuffle partitions](../../cookbook.html#j-012) — to tune the number of shuffle partitions.
