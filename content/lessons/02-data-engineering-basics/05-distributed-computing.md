---
title: Distributed Computing
summary: Split data across many machines, process it in parallel, and combine the results.
minutes: 13
level: Beginner
tags: [data-engineering, distributed-systems, parallelism]
---

## What is it?

**Distributed computing** uses many machines to solve one problem. The data is split into
pieces, each machine works on its piece, and the results are combined.

```text
one machine:  [========== 1 TB ==========]  slow
cluster:      [ 250 GB ][ 250 GB ][ 250 GB ][ 250 GB ]  parallel
```

## Why do we need it?

A single machine has limits on memory, disk and speed. When data reaches terabytes, or a job
must finish in minutes, you need more than one computer. Distribution also gives fault
tolerance: if one machine dies, another can redo its piece.

## A simple real-world example

Sorting all payment transactions for a year. One laptop would run for hours and may run out
of memory. Split the transactions by day across 30 workers, sort each day, then merge. Each
worker does less work, and the whole job finishes much sooner.

## How it works

A distributed system needs:

- **Partitioning**: how to split the data.
- **Scheduling**: which worker gets which piece.
- **Communication**: moving data between workers when needed.
- **Fault tolerance**: what happens when a worker fails.
- **Aggregation**: combining partial results.

```text
driver
  ├── worker 1: partition 1 → partial result
  ├── worker 2: partition 2 → partial result
  └── worker 3: partition 3 → partial result
                 ↓
            combine results
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">input</span><span class="flow-arrow">→ split →</span><span class="flow-box flow-box-accent">worker A</span><span class="flow-box flow-box-accent">worker B</span><span class="flow-box flow-box-accent">worker C</span></div>
  <div class="flow-row"><span class="flow-box">partials</span><span class="flow-arrow">→ combine →</span><span class="flow-box">final result</span></div>
  <figcaption>Work is split, processed in parallel, then combined. Communication between workers is the expensive part.</figcaption>
</figure>

The hard parts are not the parallelism itself but the coordination: network transfer,
stragglers, data skew and failures.

## PySpark syntax

```python
sc = spark.sparkContext
numbers = sc.parallelize(range(1, 11), 4)   # 4 partitions
squares = numbers.map(lambda n: n * n)      # runs per partition
print(squares.collect())                   # gather to driver
print(squares.reduce(lambda a, b: a + b))   # combine
```

## Commonly used code

```python
numbers = spark.sparkContext.parallelize(range(1, 11), 4)
squares = numbers.map(lambda n: n * n)
print(squares.collect())
print(squares.reduce(lambda a, b: a + b))
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Splits the numbers into four partitions on the cluster. |
| 2 | Schedules the square function on each partition. |
| 3 | Collects all squared values back to the driver as a list. |
| 4 | Reduces the partitions to one number by adding pairs. |

## Sample input

```text
numbers = 1..10, split into 4 partitions
```

## Expected output

```output
[1, 4, 9, 16, 25, 36, 49, 64, 81, 100]
385
```

## Common mistakes

- **Collecting large results**: everything comes back to the driver and can overflow
  memory.
- **Too few partitions**: some machines sit idle.
- **Too many tiny partitions**: scheduling overhead dominates.
- **Ignoring data skew**: one partition holds most of the data and takes forever.
- **Assuming order**: distributed operations do not preserve row order unless you sort.

## Performance tips

- Aim for partitions of roughly 100–200 MB.
- Filter and select columns before shuffling data.
- Avoid moving data between workers unless a wide operation requires it.
- Monitor stragglers; a single slow task can double the job time.
- Prefer built-in distributed functions over collecting to the driver.

## Interview questions

1. What is a partition, and why does it matter?
2. Why is network transfer expensive in a distributed system?
3. How does fault tolerance work when a worker fails?
4. What is data skew, and how do you spot it?
5. When is a single machine a better choice than a cluster?

## Practice exercises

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

Distributed computing splits data, processes pieces in parallel and combines results. It
buys scale and fault tolerance at the cost of coordination. Partitions, skew and data
movement are the concepts that decide whether the cluster is fast or wasteful.

See also [Driver and Executors](../03-spark-architecture/driver-and-executors.html) — for the driver and executor roles in a distributed job.
