---
title: Transformations vs Actions
summary: Tell the calls that build a plan apart from the calls that run it and return results.
minutes: 12
level: Beginner
tags: [spark, transformations, actions, lazy-evaluation]
---

## What is it?

Spark operations come in two kinds. A **transformation** returns a new DataFrame or RDD and is lazy. An **action** returns a value to the driver or writes data and triggers a job.

## Example

In a recipe, chopping, mixing and baking transform the ingredients; serving the dish is the action. You can change the recipe until you serve it.

## How it works

| Transformations (lazy) | Actions (eager) |
| --- | --- |
| `select`, `filter`, `where` | `show`, `count`, `collect` |
| `withColumn`, `drop`, `distinct` | `take`, `first`, `head` |
| `join`, `union`, `groupBy` | `write`, `foreach`, `toPandas` |
| `orderBy`, `limit`, `repartition` | `explain` (no job, but prints) |

```diagram
{"name": "lazy-evaluation", "caption": "Transformations extend the plan. Actions run it and return a result or write data.", "alt": "Transformations feeding a plan that an action executes"}
```

`explain()` is special: it does not run the job, but it also does not return data.

## Code

```python
df = spark.range(10)
transformed = df.withColumn("double", df.id * 2)
print(transformed.count())
print(transformed.take(3))
```

| Line | What it does |
| --- | --- |
| 1 | Creates 10 rows. |
| 2 | Adds a column; this is a transformation and does not run. |
| 3 | count() is an action and prints 10. |
| 4 | take(3) is an action that returns the first three rows. |

Expected output:

```output
10
[Row(id=0, double=0), Row(id=1, double=2), Row(id=2, double=4)]
```

## Common mistakes

- **Forgetting an action.** Building a DataFrame and never triggering it.
- **Running several actions on an uncached DataFrame.** The plan runs each time.
- **Using `collect()` instead of `show()` or `take()`.** The driver can run out of memory.
- **Thinking `explain()` executes the job.** It only prints the plan.

## Practice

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

Transformations build a lazy plan; actions execute it and return results or write data. Keep them straight to avoid silent no-ops, repeated work and driver memory problems. Cache when several actions reuse the same plan.

See also [Narrow vs Wide Transformations](narrow-vs-wide-transformations.html) — for the cost difference between transformation kinds.
