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

**Lazy evaluation** means Spark records transformations but does not execute them
immediately. Work starts only when an **action** asks for a result.

```python
df = spark.read.csv("data/orders.csv", header=True)   # nothing runs
filtered = df.filter(df.order_id.isNotNull())         # still nothing
rows = filtered.count()                              # now a job runs
```

## Why do we need it?

If Spark ran each step immediately, it would materialize huge intermediate results and miss
chances to optimize. Laziness lets Spark see the whole chain first: push filters down, skip
unused columns, pipeline narrow operations and choose join strategies. It also avoids work
when the final result does not need some steps.

## A simple real-world example

A shopping trip:

- writing the list is lazy (no shopping yet),
- going to the store and buying is the action.

You can edit the list as much as you like before leaving. Once you shop, the list is fixed
and the work happens.

## How it works

- **Transformations** return a new DataFrame: `select`, `filter`, `withColumn`, `join`,
  `groupBy`, `orderBy`, `distinct`.
- **Actions** return a value or write data: `show`, `count`, `collect`, `take`, `first`,
  `write`, `foreach`.

```python
plan = df.select("id", "amount").filter("amount > 0")  # no execution
plan.explain()                                        # prints the plan only
plan.show()                                           # action: executes
```

```diagram
{"name": "lazy-evaluation", "caption": "Transformations only extend the plan. The action is what triggers execution.", "alt": "Transformations building a plan until an action triggers execution"}
```

Some operations look lazy but are not: `inferSchema=True` samples the file and runs a job,
and `df.cache()` marks data for caching but fills it only when an action runs.

## PySpark syntax

```python
df = spark.read.parquet("data/orders/")
result = df.filter(df.amount > 100).select("order_id", "amount")
result.explain()     # plan only
result.show()        # action
```

## Commonly used code

```python
df = spark.read.csv("data/orders.csv", header=True)
filtered = df.filter(df.order_id.isNotNull())
print("nothing has run yet")
rows = filtered.count()
print(f"rows: {rows}")
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates a DataFrame; no Spark job yet with schema inference off. |
| 2 | Adds a filter to the plan; still no job. |
| 3 | Prints a plain Python message before any Spark work. |
| 4 | count() is an action, so the plan executes and returns a number. |
| 5 | Prints the returned row count. |

## Sample input

```text
order_id,amount
1,120.0
2,80.5
,45.0
```

## Expected output

```output
nothing has run yet
rows: 2
```

## Common mistakes

- **Expecting a transformation to do something**: nothing happens until an action.
- **Calling `explain()` and thinking it ran the job**: it only prints the plan.
- **Forgetting that schema inference runs a job at read time**.
- **Repeating actions without caching**: each action recomputes the plan.
- **Blaming a slow read when the time is in the first action**.

## Performance tips

- Put all transformations in one chain, then run one action.
- Cache a DataFrame if several actions reuse it.
- Avoid `collect()` when `show()` or `take()` is enough.
- Filter early; laziness lets Spark optimize, but smaller data still helps.
- Use `explain()` to inspect before triggering an expensive job.

## Interview questions

1. What is the difference between a transformation and an action?
2. Why does Spark delay execution?
3. Name three actions and three transformations.
4. Does `cache()` trigger computation?
5. What is one operation that runs a job even though it looks like a read?

## Practice exercises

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

Spark builds a plan lazily and executes it only on an action. This lets Catalyst optimize
the whole chain and avoids needless intermediate work. Remember the exceptions (schema
inference, caching) and cache when multiple actions reuse the same result.

See also [Transformations vs Actions](transformations-vs-actions.html) — for which calls build a plan and which calls run it.
