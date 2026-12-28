---
title: Narrow vs Wide Transformations
summary: Know which operations keep data in place and which force a shuffle across partitions.
minutes: 13
level: Beginner
tags: [spark, transformations, shuffle, performance]
video: narrow-vs-wide
videoCaption: "Start with four partitions. Each row lives i…"
chapters:
  - { time: 0, label: "Start with four partitions. Each row lives i…" }
  - { time: 5, label: "Narrow" }
  - { time: 11, label: "No row crosses the network. Everything stays…" }
  - { time: 16, label: "Wide" }
  - { time: 22, label: "Spark writes each row to a new partition by…" }
  - { time: 28, label: "All rows with key A land in one partition, k…" }
  - { time: 33, label: "That network trip is a stage boundary, and t…" }
  - { time: 38, label: "Narrow stays put. Wide moves data. Both are…" }
---

## What is it?

- A **narrow transformation** processes each input partition into at most one output
  partition. No data moves between partitions.
- A **wide transformation** needs data from many input partitions to build each output
  partition. It triggers a **shuffle**.

```text
narrow:  partition → partition
wide:    many partitions → many partitions
```

## Why do we need it?

Wide transformations are where most Spark time and memory go. They write shuffle files,
move data over the network and create stage boundaries. If you can turn a wide operation
into a narrow one, or shrink the data before the shuffle, the job gets dramatically faster.

## A simple real-world example

A classroom of exam sheets:

- grading each student's sheet is narrow: one teacher handles one sheet start to finish.
- ranking all students requires collecting every score in one place: that is wide.

## How it works

| Narrow | Wide |
| --- | --- |
| `select`, `filter`, `withColumn` | `groupBy` + aggregate |
| `map`, `flatMap`, `mapPartitions` | `join` (sort-merge / shuffle hash) |
| `union` | `distinct`, `dropDuplicates` |
| `coalesce` (no shuffle) | `orderBy`, `repartition` |

```diagram
{"name": "narrow-wide", "caption": "Narrow transformations stay within a partition; wide transformations exchange data across partitions.", "alt": "Narrow operations keeping data local versus wide operations shuffling it"}
```

Because narrow steps can be pipelined, Spark runs `filter → select → withColumn` in one
stage, task by task. A wide step forces the upstream stage to finish first.

A broadcast join is special: the small table is sent to every partition, so each partition
can join locally. That avoids the big shuffle.

## PySpark syntax

```python
# narrow chain
clean = df.filter(df.amount > 0).select("order_id", "amount")

# wide operations
by_customer = clean.groupBy("customer_id").sum("amount")
ranked = clean.orderBy(clean.amount.desc())
```

## Commonly used code

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
narrow = orders.filter(orders.amount > 0).select("order_id", "amount")
wide = narrow.groupBy("order_id").sum("amount")
wide.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Reads the orders file. |
| 2 | Chains two narrow operations: filter then column selection. |
| 3 | Groups by order id; this is wide and needs a shuffle. |
| 4 | Prints the result, triggering the job. |

## Sample input

```text
order_id,amount
1,120.0
1,30.0
2,80.0
```

## Expected output

```output
+--------+-----------+
|order_id|sum(amount)|
+--------+-----------+
|       1|      150.0|
|       2|       80.0|
+--------+-----------+
```

## Common mistakes

- **Assuming every join is wide**: broadcast joins avoid the big shuffle.
- **Filtering after a wide step**: filter before `groupBy` to shuffle less data.
- **Using `distinct()` casually**: it is a wide operation with a shuffle.
- **Ignoring stage boundaries**: a wide step ends the stage and waits for all tasks.
- **Repartitioning before an already-wide step**: it adds a second shuffle.

## Performance tips

- Filter and select before wide operations.
- Pre-aggregate on the map side (Spark does this for many aggregates).
- Use broadcast joins for small dimension tables.
- Reduce shuffle partitions when the shuffled data is small.
- Watch skew: one hot key can dominate a wide stage.

## Interview questions

1. What defines a narrow transformation?
2. Give three wide transformations.
3. Why does a wide transformation create a stage boundary?
4. How can a join avoid a shuffle?
5. How would you reduce the cost of a `groupBy`?

## Practice exercises

```quiz
{
  "question": "Which of these is a wide transformation?",
  "options": ["filter", "select", "groupBy", "withColumn"],
  "answer": 2,
  "explanation": "groupBy needs rows from many partitions, so it performs a shuffle. The others keep each partition independent."
}
```

```exercise
{
  "title": "Shrink before the shuffle",
  "prompt": "Keep only paid orders with a positive amount before grouping by customer and summing.",
  "starter": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\n# filter first, then group",
  "solution": "orders = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\npaid = orders.filter((orders.status == \"paid\") & (orders.amount > 0))\ntotals = paid.groupBy(\"customer_id\").sum(\"amount\")\ntotals.show()",
  "explanation": "The filters are narrow, so they run in the first stage and shrink what the wide groupBy has to shuffle."
}
```

## Summary

Narrow transformations keep each partition independent and pipeline together. Wide
transformations move data across partitions, cost a shuffle and start a new stage. Shrink
data with narrow operations first, and prefer broadcast joins when one side is small.

See also [Shuffle](shuffle.html) — for the wide exchange that moves data between stages.
