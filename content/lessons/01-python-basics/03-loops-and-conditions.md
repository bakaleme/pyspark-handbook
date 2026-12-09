---
title: Loops and Conditions
summary: Repeat work with for and while loops, and make decisions with if, elif and else.
minutes: 14
level: Beginner
tags: [python, loops, control-flow]
---

## What is it?

**Conditions** choose a path: `if`, `elif`, `else`. **Loops** repeat a block: `for` over a
collection, or `while` until a condition changes.

```python
status = "paid"
if status == "paid":
    print("ship it")

for i in range(3):
    print(i)
```

## Why do we need it?

Every program makes decisions and repeats work. Data pipelines do it constantly: skip bad
rows, retry a failed read, process each file in a folder, or label a column based on a
value. Loops and conditions are the control flow that ties everything together.

## A simple real-world example

A shipping rule:

- if the order is paid, ship it
- elif it is pending, send a reminder
- else, cancel it

```python
for status in ["paid", "pending", "cancelled"]:
    if status == "paid":
        print(status, "-> ship")
    elif status == "pending":
        print(status, "-> remind")
    else:
        print(status, "-> cancel")
```

## How it works

An `if` block runs when its condition is **truthy**. Python treats `0`, `""`, `[]`, `{}`,
`None` and `False` as false; most other values are true. Only the first matching branch
runs.

A `for` loop walks through an iterable and runs the body once per item. A `while` loop
repeats while its condition stays true. `break` leaves the loop, `continue` skips to the next
item.

```python
n = 0
while n < 3:
    n += 1
    if n == 2:
        continue
    print(n)     # 1, then 3
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">item</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">condition?</span><span class="flow-arrow">→ yes →</span><span class="flow-box">action</span></div>
  <div class="flow-row"><span class="flow-box"></span><span class="flow-arrow">→ no →</span><span class="flow-box">next item</span></div>
  <figcaption>Each item goes through the same decision. The loop ends when there are no items left.</figcaption>
</figure>

## PySpark syntax

In Spark, `if` becomes a column expression with `F.when(...).otherwise(...)`. Loops still run
in Python on the driver, for example to walk column names.

```python
from pyspark.sql import functions as F

df.withColumn(
    "size",
    F.when(F.col("amount") > 100, "large").otherwise("small"),
)

for column in df.columns:
    print(column)
```

## Commonly used code

```python
scores = [72, 95, 58, 81]
for score in scores:
    if score >= 90:
        grade = "A"
    elif score >= 70:
        grade = "B"
    else:
        grade = "C"
    print(score, grade)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates the list of scores. |
| 2 | Starts a loop that visits each score. |
| 3 | Checks the first condition: 90 or more. |
| 4 | Assigns an A when it matches. |
| 5 | Checks the next condition only if the first failed. |
| 6 | Assigns a B for 70 or more. |
| 7 | Runs when neither earlier condition matched. |
| 8 | Assigns a C. |
| 9 | Prints the score and its grade. |

## Sample input

```text
scores = [72, 95, 58, 81]
```

## Expected output

```output
72 B
95 A
58 C
81 B
```

## Common mistakes

- **Using `=` instead of `==`**: assignment in a condition is invalid or changes a value.
- **Off-by-one ranges**: `range(3)` gives `0, 1, 2`, not `1, 2, 3`.
- **Forgetting the colon**: `if x > 0` without `:` is a syntax error.
- **Wrong branch order**: put the most specific condition first. A `>= 70` check before
  `>= 90` would turn a 95 into a B.
- **Looping over a DataFrame row by row**: it is slow and uses driver memory. Use column
  functions instead.

## Performance tips

- Prefer vectorized column expressions in Spark over Python loops over rows.
- Move filters before loops so you process less data.
- Avoid `while True` without a clear exit condition.
- Use `enumerate` when you need both index and item, instead of a separate counter.

## Interview questions

1. What is the difference between `break` and `continue`?
2. Which values are falsy in Python?
3. How does `F.when(...).otherwise(...)` replace an `if` statement in Spark?
4. When would a `while` loop be better than a `for` loop?
5. Why is iterating over DataFrame rows with a loop a bad idea?

## Practice exercises

```quiz
{
  "question": "What does break do inside a loop?",
  "options": ["Skips the rest of the current item", "Leaves the loop immediately", "Restarts the loop", "Raises an exception"],
  "answer": 1,
  "explanation": "break ends the whole loop. continue skips only the rest of the current iteration."
}
```

```exercise
{
  "title": "Sum the even numbers",
  "prompt": "Use a loop to add only the even numbers from 1 to 10 and print the total.",
  "starter": "total = 0\nfor n in range(1, 11):\n    # add even numbers here\n    pass\nprint(total)",
  "solution": "total = 0\nfor n in range(1, 11):\n    if n % 2 == 0:\n        total += n\nprint(total)",
  "explanation": "n % 2 == 0 is true for even numbers, so only those are added. The result is 30."
}
```

## Summary

`if`/`elif`/`else` choose one branch, and `for`/`while` repeat work. In PySpark, conditions on
columns use `when`/`otherwise`, while Python loops stay on the driver. Keep branch order
specific and never loop over millions of rows when a column function will do.

See also [when and otherwise](../05-dataframe-operations/when-otherwise.html) — for the column-level equivalent of branching logic in Spark.
