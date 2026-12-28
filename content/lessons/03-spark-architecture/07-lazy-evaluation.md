---
title: Lazy Evaluation
summary: Understand why Spark waits for an action before running anything, and what that buys you.
minutes: 12
level: Beginner
tags: [spark, lazy-evaluation, transformations, actions]
video: lazy-evaluation
videoCaption: "Transformations only build a plan"
chapters:
  - { time: 0, label: "Transformations only build a plan" }
  - { time: 6, label: "Nothing is read, nothing is computed yet" }
  - { time: 12, label: "Each step is added to the plan, waiting" }
  - { time: 18, label: "An action like show() asks for a result" }
  - { time: 24, label: "Now Spark runs the whole plan at once" }
  - { time: 32, label: "The result comes back after the job finishes" }
  - { time: 40, label: "No action, no work" }
---

## What is it?

**Lazy evaluation** means Spark records transformations but does not execute them immediately. Work starts only when an **action** asks for a result.

## Example

A shopping list is lazy: writing items does no shopping. Going to the store and buying is the action. You can edit the list freely until then.

## How it works

- **Transformations** return a new DataFrame: `select`, `filter`, `withColumn`, `join`, `groupBy`, `orderBy`, `distinct`.
- **Actions** return a value or write data: `show`, `count`, `collect`, `take`, `first`, `write`, `foreach`.

```diagram
{"name": "lazy-evaluation", "caption": "Transformations only extend the plan. The action is what triggers execution.", "alt": "Transformations building a plan until an action triggers execution"}
```

Seeing the whole chain lets Spark push filters down, skip unused columns and pipeline narrow operations. Some operations look lazy but are not: `inferSchema=True` samples the file and runs a job, and `df.cache()` fills the cache only when an action runs.

## Code

Input: `data/orders.csv` with `order_id` and `amount`, including one blank `order_id`.

```python
df = spark.read.csv("data/orders.csv", header=True)
filtered = df.filter(df.order_id.isNotNull())
print("nothing has run yet")
rows = filtered.count()
print(f"rows: {rows}")
```

| Line | What it does |
| --- | --- |
| 1 | Creates a DataFrame; no Spark job yet with schema inference off. |
| 2 | Adds a filter to the plan; still no job. |
| 3 | Prints a plain Python message before any Spark work. |
| 4 | count() is an action, so the plan executes and returns a number. |
| 5 | Prints the returned row count. |

Expected output:

```output
nothing has run yet
rows: 2
```

## Common mistakes

- **Expecting a transformation to run.** Nothing happens until an action.
- **Calling `explain()` and thinking it ran the job.** It only prints the plan.
- **Forgetting that schema inference runs a job at read time.**
- **Repeating actions without caching.** Each action recomputes the plan.

## Practice

```quiz
{
  "question": "Which of these triggers a Spark job?",
  "options": ["df.filter(...)", "df.select(...)", "df.count()", "df.withColumn(...)"],
  "answer": 2,
  "explanation": "count() is an action. The others are transformations that only extend the plan."
}
```

```exercise
{
  "title": "Classify the calls",
  "prompt": "Given df, identify which line runs a job: filtered = df.filter(...), filtered.show(), filtered.explain().",
  "starter": "filtered = df.filter(df.amount > 0)\n# which of these runs a job?\nfiltered.explain()\nfiltered.show()",
  "solution": "filtered = df.filter(df.amount > 0)\nfiltered.explain()   # plan only\nfiltered.show()      # action: runs the job",
  "explanation": "filter is a transformation, explain only prints the plan, and show is an action that executes it."
}
```

## Summary

Spark builds a plan lazily and executes it only on an action. This lets Catalyst optimize the whole chain and avoids needless intermediate work. Remember the exceptions (schema inference, caching) and cache when multiple actions reuse the same result.

See also [Transformations vs Actions](transformations-vs-actions.html) — for which calls build a plan and which calls run it.
