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

A **narrow transformation** processes each input partition into at most one output partition, so no data moves between partitions. A **wide transformation** needs data from many input partitions to build each output partition and triggers a **shuffle**.

## Example

Grading each student's exam sheet is narrow: one teacher handles one sheet start to finish. Ranking all students requires collecting every score in one place, which is wide.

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

Narrow steps pipeline together, so `filter → select → withColumn` runs in one stage, task by task. A wide step forces the upstream stage to finish first. A broadcast join sends the small table to every partition, avoiding the big shuffle.

## Code

Input: `data/orders.csv` with columns `order_id` and `amount`.

```python
orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
narrow = orders.filter(orders.amount > 0).select("order_id", "amount")
wide = narrow.groupBy("order_id").sum("amount")
wide.show()
```

| Line | What it does |
| --- | --- |
| 1 | Reads the orders file. |
| 2 | Chains two narrow operations: filter then column selection. |
| 3 | Groups by order id; this is wide and needs a shuffle. |
| 4 | Prints the result, triggering the job. |

Expected output:

```output
+--------+-----------+
|order_id|sum(amount)|
+--------+-----------+
|       1|      150.0|
|       2|       80.0|
+--------+-----------+
```

## Common mistakes

- **Assuming every join is wide.** Broadcast joins avoid the big shuffle.
- **Filtering after a wide step.** Filter before `groupBy` to shuffle less data.
- **Using `distinct()` casually.** It is a wide operation with a shuffle.
- **Repartitioning before an already-wide step.** It adds a second shuffle.

## Practice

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

Narrow transformations keep each partition independent and pipeline together. Wide transformations move data across partitions, cost a shuffle and start a new stage. Shrink data with narrow operations first, and prefer broadcast joins when one side is small.

See also [Shuffle](shuffle.html) — for the wide exchange that moves data between stages.
