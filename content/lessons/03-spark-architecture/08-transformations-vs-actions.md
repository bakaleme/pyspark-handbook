---
title: Transformations vs Actions
summary: Tell the calls that build a plan apart from the calls that run it and return results.
minutes: 12
level: Beginner
tags: [spark, transformations, actions, lazy-evaluation]
---

## What is it?

Spark operations come in two kinds:

- A **transformation** returns a new DataFrame or RDD. It is lazy.
- An **action** returns a value to the driver or writes data. It triggers a job.

```python
filtered = df.filter(df.amount > 0)   # transformation
filtered.count()                     # action
```

## Why do we need it?

Mixing them up causes confusing behaviour: "my code does nothing", "my job runs twice",
"why did the driver run out of memory?". Knowing which calls execute also tells you where
to cache, where to inspect a plan and where performance tuning starts.

## A simple real-world example

A recipe:

- chopping, mixing and baking are transformations of the ingredients,
- serving the dish is the action.

You can change the recipe before cooking. Once you serve, the work has happened.

## How it works

| Transformations (lazy) | Actions (eager) |
| --- | --- |
| `select`, `filter`, `where` | `show`, `count`, `collect` |
| `withColumn`, `drop`, `distinct` | `take`, `first`, `head` |
| `join`, `union`, `groupBy` | `write`, `foreach`, `toPandas` |
| `orderBy`, `limit`, `repartition` | `explain` (no job, but prints) |

```python
df = spark.range(5)
step = df.withColumn("double", df.id * 2)   # lazy
step.explain()                             # prints plan, no job
step.show()                                # action: job
```

```diagram
{"name": "lazy-evaluation", "caption": "Transformations extend the plan. Actions run it and return a result or write data.", "alt": "Transformations feeding a plan that an action executes"}
```

`explain()` is special: it does not run the job, but it also does not return data.

## PySpark syntax

```python
df = spark.read.parquet("data/orders/")

# transformations
clean = df.filter(df.amount > 0).select("order_id", "amount")

# actions
clean.show()
print(clean.count())
```

## Commonly used code

```python
df = spark.range(10)
transformed = df.withColumn("double", df.id * 2)
print(transformed.count())
print(transformed.take(3))
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates 10 rows. |
| 2 | Adds a column; this is a transformation and does not run. |
| 3 | count() is an action and prints 10. |
| 4 | take(3) is an action that returns the first three rows. |

## Sample input

```text
range(10) = 0..9
```

## Expected output

```output
10
[Row(id=0, double=0), Row(id=1, double=2), Row(id=2, double=4)]
```

## Common mistakes

- **Forgetting an action**: building a DataFrame and never triggering it.
- **Running several actions on an uncached DataFrame**: the plan runs each time.
- **Using `collect()` instead of `show()` or `take()`**: the driver can run out of memory.
- **Thinking `explain()` executes the job**: it only prints the plan.
- **Writing inside a loop**: many small jobs instead of one.

## Performance tips

- Cache when the same transformed DataFrame feeds several actions.
- Prefer `take(n)` over `collect()` for inspection.
- Combine writes: one job writing a union beats many small writes.
- Check the Spark UI to see which action started which job.
- Avoid actions inside transformation callbacks.

## Interview questions

1. Give three transformations and three actions.
2. Which of `show`, `filter`, `count`, `select` trigger a job?
3. What does `collect()` do, and why is it risky?
4. Does `explain()` run the job?
5. How does caching change the cost of repeated actions?

## Practice exercises

```quiz
{
  "question": "Which call is a transformation?",
  "options": ["count()", "show()", "withColumn()", "write()"],
  "answer": 2,
  "explanation": "withColumn returns a new DataFrame lazily. The others are actions."
}
```

```exercise
{
  "title": "One transformation, one action",
  "prompt": "Create a range of 20, keep even numbers, and count them.",
  "starter": "df = spark.range(20)\n# filter evens and count",
  "solution": "df = spark.range(20)\nevens = df.filter(df.id % 2 == 0)\nprint(evens.count())",
  "explanation": "filter is lazy, and count triggers the job. There are 10 even numbers from 0 to 19."
}
```

## Summary

Transformations build a lazy plan; actions execute it and return results or write data.
Keep them straight to avoid silent no-ops, repeated work and driver memory problems. Cache
when several actions reuse the same plan, and prefer small actions while exploring.

See also [Narrow vs Wide Transformations](narrow-vs-wide-transformations.html) — for the cost difference between transformation kinds.
