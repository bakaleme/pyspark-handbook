---
title: Distributed Computing
summary: Split data across many machines, process it in parallel, and combine the results.
minutes: 13
level: Beginner
tags: [data-engineering, distributed-systems, parallelism]
---

## What is it?

**Distributed computing** uses many machines to solve one problem. Data is split into pieces, each machine works on its piece, and the results are combined.

## Example

Sorting a year of payment transactions. One laptop would run for hours and may run out of memory; splitting transactions by day across 30 workers and merging the sorted days finishes much sooner.

## How it works

- A distributed system needs **partitioning** (how to split the data), **scheduling** (which worker gets which piece), **communication**, **fault tolerance** and **aggregation**.
- Work is split, processed in parallel, then partial results are combined. Network transfer is the expensive part.
- The hard parts are coordination: network transfer, stragglers, data skew and failures.
- Fault tolerance means a failed worker's piece can be redone elsewhere.

## Code

The input is the numbers 1 to 10, split into four partitions. Square each number, collect the results, then reduce them to one sum.

```python
numbers = spark.sparkContext.parallelize(range(1, 11), 4)
squares = numbers.map(lambda n: n * n)
print(squares.collect())
print(squares.reduce(lambda a, b: a + b))
```

| Line | What it does |
| --- | --- |
| 1 | Splits the numbers into four partitions on the cluster. |
| 2 | Schedules the square function on each partition. |
| 3 | Collects all squared values back to the driver as a list. |
| 4 | Reduces the partitions to one number by adding pairs. |

Expected output:

```output
[1, 4, 9, 16, 25, 36, 49, 64, 81, 100]
385
```

## Common mistakes

- **Collecting large results**: everything comes back to the driver and can overflow memory.
- **Too few partitions**: some machines sit idle.
- **Too many tiny partitions**: scheduling overhead dominates.
- **Ignoring data skew**: one partition holds most of the data and takes forever.

## Practice

```quiz
{
  "question": "Why does data get split into partitions in a distributed system?",
  "options": ["To save disk space", "So workers can process pieces in parallel", "To sort the data", "To encrypt it"],
  "answer": 1,
  "explanation": "Partitions are the unit of parallel work. Each partition can be processed independently by a worker."
}
```

```exercise
{
  "title": "Parallel sum of even numbers",
  "prompt": "Parallelize 1 to 100 in 4 partitions, keep even numbers and sum them.",
  "starter": "numbers = spark.sparkContext.parallelize(range(1, 101), 4)\n# filter evens and sum",
  "solution": "numbers = spark.sparkContext.parallelize(range(1, 101), 4)\nevens = numbers.filter(lambda n: n % 2 == 0)\nprint(evens.sum())",
  "explanation": "Each partition filters and sums locally, then the partial sums are combined. The result is 2550."
}
```

## Summary

Distributed computing splits data, processes pieces in parallel and combines results, buying scale and fault tolerance at the cost of coordination. Partitions, skew and data movement decide whether a cluster is fast or wasteful.

See also [Driver and Executors](../03-spark-architecture/driver-and-executors.html) — for the driver and executor roles in a distributed job.
