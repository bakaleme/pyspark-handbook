---
title: show, count, collect and take
summary: Run your first actions and bring results back from Spark.
minutes: 11
level: Beginner
tags: [pyspark, actions, debugging]
---

## What is it?

These are **actions**: calls that make Spark actually run a job.

- `show(n)` prints up to `n` rows as a table.
- `count()` returns the number of rows.
- `collect()` returns every row to the driver as a Python list of `Row`.
- `take(n)` returns the first `n` rows as a list.

```python
df.show(5)
df.count()
df.collect()
df.take(2)
```

## Why do we need it?

Transformations are lazy: they only build a plan. Nothing executes until an action asks for a result. Actions are how you inspect data, get counts for logs, and pull small results into Python for tests or further processing.

## A simple real-world example

While debugging a pipeline you want to know three things:

1. Does the DataFrame have rows? `count()`
2. What do they look like? `show(5)`
3. What is the first record exactly? `take(1)`

## How it works

```diagram
{"name": "lazy-evaluation", "caption": "Transformations build a plan; an action such as count() or show() executes it.", "alt": "A chain of transformations collected into a plan, then executed by an action"}
```

An action tells Spark to submit the plan as a **job**. The job is split into stages (shuffles create boundaries) and tasks (one per partition). Results come back to the driver.


Details worth knowing:

- **Databricks `display(df)` vs portable `df.show()`.** In a Databricks notebook,
  `display(df)` renders an interactive table with built-in charts and sorting. It is
  notebook-only: it does not exist in a plain PySpark script, a CLI job, or a pytest suite.
  `df.show()` works everywhere — scripts, CLI, tests, Databricks. Keep `display()` in
  notebook cells only; never put it inside reusable library code.
- `show(n)` only brings back `n` rows but still scans the data to produce them.
- `count()` scans everything.
- `take(n)` stops as soon as it has `n` rows, so it can be much cheaper than `count()`.
- `collect()` moves all rows to one machine: dangerous for big data.

Every action recomputes the plan unless the DataFrame is cached.

## PySpark syntax

```python
df.show()                    # 20 rows, long strings truncated
df.show(5, truncate=False)    # 5 rows, full values
df.show(vertical=True)       # one row per block

df.count()
df.take(3)                   # list of Rows
df.first()                   # first Row, or None
df.collect()                 # list of all Rows
```

## Commonly used code

```python
employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000)],
    ["id", "name", "department", "salary"],
)
employees.show(1)
print("count:", employees.count())
print("take:", employees.take(2))
print("collect:", employees.collect()[0])
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1-4 | Creates a two-row employees DataFrame. |
| 5 | Prints only the first row as a table. |
| 6 | Counts all rows and prints the number. |
| 7 | Takes two rows to the driver and prints the list. |
| 8 | Collects everything, then prints the first `Row`. |

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Sales       | 90000
```

## Expected output

```output
+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ada|Engineering|120000|
+---+----+-----------+------+

count: 2
take: [Row(id=1, name='Ada', department='Engineering', salary=120000), Row(id=2, name='Bola', department='Sales', salary=90000)]
collect: Row(id=1, name='Ada', department='Engineering', salary=120000)
```

## Common mistakes

- **Calling `collect()` on a large DataFrame.** All rows go to the driver's memory and can crash it. Use `show` or `take`.
- **Using `count()` just to check whether data exists.** `take(1)` is cheaper.
- **Forgetting that every action re-runs the plan.** Two actions mean two jobs unless you cache.
- **Assuming `show()` returns data.** It prints and returns `None`.
- **Expecting `take` to return a DataFrame.** It returns a Python list.
- **Calling `display(df)` in reusable code.** It fails outside Databricks notebooks (scripts,
  CLI, pytest). Use `df.show()` there; reserve `display(df)` for interactive notebook cells.
- **Being surprised by truncation.** `show()` cuts long strings at 20 characters unless `truncate=False`.

## Performance tips

- Cache a DataFrame that feeds several actions: `df.cache()` then `count()` once to materialize it.
- Bring back as little as possible: `take`, `show(n)`, or aggregate before `collect`.
- Write results to files instead of collecting them in production.
- `count()` is a full scan; keep it out of tight loops.
- Inspect the plan with `explain()` before running an expensive action.

## Interview questions

1. What is the difference between a transformation and an action?
2. Which of `select`, `show`, `count`, `filter`, `take` are actions?
3. What does `collect()` do, and why is it risky?
4. How is `take(5)` different from `limit(5)`?
5. Why might two `count()` calls on the same DataFrame do the work twice?

## Practice exercises

```quiz
{
  "question": "Which call actually runs a Spark job?",
  "options": ["df.filter(...)", "df.select(...)", "df.count()", "df.withColumn(...)"],
  "answer": 2,
  "explanation": "count() is an action, so it triggers execution. The others are lazy transformations."
}
```

```exercise
{
  "title": "Inspect an orders DataFrame",
  "prompt": "Print the row count of orders and show its first 3 rows as a table.",
  "starter": "orders = spark.read.csv(path, header=True)\n# inspect here",
  "solution": "orders = spark.read.csv(path, header=True)\nprint(orders.count())\norders.show(3)",
  "explanation": "count() returns the total, show(3) prints a small table. Both are actions and run a job."
}
```

## Summary

Actions execute the plan: `show` prints, `count` counts, `take` grabs a few rows, `collect` brings everything back. Use the smallest action that answers your question, and cache when you need several actions on the same data.

See also [Actions: count, collect and take](../../cookbook.html#a-016) — to practice the main actions together.
