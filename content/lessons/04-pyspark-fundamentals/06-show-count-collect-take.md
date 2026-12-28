---
title: show, count, collect and take
summary: Run your first actions and bring results back from Spark.
minutes: 11
level: Beginner
tags: [pyspark, actions, debugging]
---

## What is it?

These are **actions**: calls that make Spark actually run a job. `show(n)` prints up to `n` rows as a table, `count()` returns the number of rows, `collect()` returns every row to the driver as a list of `Row`, and `take(n)` returns the first `n` rows as a list.

## Example

While debugging a pipeline you want to know three things: does the DataFrame have rows (`count()`), what do they look like (`show(5)`), and what is the first record (`take(1)`).

## How it works

```diagram
{"name": "lazy-evaluation", "caption": "Transformations build a plan; an action such as count() or show() executes it.", "alt": "A chain of transformations collected into a plan, then executed by an action"}
```

Transformations are lazy: they only build a plan. An action tells Spark to submit that plan as a **job**, split into stages (shuffles create boundaries) and tasks (one per partition). Results come back to the driver.

- `show(n)` brings back `n` rows but still scans the data to produce them.
- `count()` scans everything.
- `take(n)` stops as soon as it has `n` rows, so it can be cheaper than `count()`.
- `collect()` moves all rows to one machine, which is dangerous for big data.

Every action recomputes the plan unless the DataFrame is cached. `df.show()` works everywhere; `display(df)` is a Databricks notebook-only shortcut with interactive tables.

## Code

The code creates a two-row employees DataFrame and runs four actions on it.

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

| Line | What it does |
| --- | --- |
| 1-4 | Creates a two-row employees DataFrame. |
| 5 | Prints only the first row as a table. |
| 6 | Counts all rows and prints the number. |
| 7 | Takes two rows to the driver and prints the list. |
| 8 | Collects everything, then prints the first `Row`. |

Expected output:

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

- **Calling `collect()` on a large DataFrame.** All rows go to the driver's memory and can crash it; use `show` or `take`.
- **Using `count()` just to check whether data exists.** `take(1)` is cheaper.
- **Forgetting that every action re-runs the plan.** Two actions mean two jobs unless you cache.
- **Assuming `show()` returns data or `take()` returns a DataFrame.** `show()` returns `None`; `take()` returns a Python list.

## Practice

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
