---
title: List Comprehensions
summary: Build lists, dicts and sets in one readable line with expressions, loops and filters.
minutes: 11
level: Beginner
tags: [python, comprehensions, collections]
---

## What is it?

A **list comprehension** builds a new list from an iterable in a single expression:

```python
[n * n for n in [1, 2, 3]]    # [1, 4, 9]
```

The same idea works for dicts and sets:

```python
{n: n * n for n in [1, 2]}    # {1: 1, 2: 4}
```

## Why do we need it?

The pattern "make a new collection from an old one" appears everywhere: cleaning names,
extracting columns, parsing lines, filtering rows. A comprehension says it in one line
without an empty list, a loop and an append. It is also a little faster than manual
appending because the list is built in one go.

## A simple real-world example

You read a list of raw CSV lines and want only the valid prices:

```python
lines = ["A1,120.0", "A2,bad", "A3,80.5"]
prices = [float(line.split(",")[1]) for line in lines if line.split(",")[1] != "bad"]
# [120.0, 80.5]
```

## How it works

The general form is:

```text
[expression for item in iterable if condition]
```

1. The loop takes each item.
2. The `if` condition filters items out.
3. The expression is computed for the items that pass.
4. The results are collected into a new collection.

```python
words = ["spark", "is", "fast"]
lengths = [len(w) for w in words]        # [5, 2, 4]
long_words = [w for w in words if len(w) > 3]  # ['spark']
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">item</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">if condition</span><span class="flow-arrow">→</span><span class="flow-box">expression</span><span class="flow-arrow">→</span><span class="flow-box">new list</span></div>
  <figcaption>The filter runs before the expression. Only items that pass are transformed and collected.</figcaption>
</figure>

## PySpark syntax

Comprehensions are common in driver code around Spark: picking columns, building rename
maps or collecting a few rows.

```python
order_cols = [c for c in df.columns if c.startswith("order_")]
rename = {c: c.replace(" ", "_") for c in df.columns}
ids = [row["id"] for row in df.select("id").limit(10).collect()]
```

## Commonly used code

```python
numbers = [1, 2, 3, 4, 5, 6]
squares = [n * n for n in numbers]
evens = [n for n in numbers if n % 2 == 0]
labels = {n: ("even" if n % 2 == 0 else "odd") for n in numbers}
print(squares)
print(evens)
print(labels[3])
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates the source list. |
| 2 | Squares every number and collects the results. |
| 3 | Keeps only numbers divisible by two. |
| 4 | Builds a dict where each key is a number and each value is a label. |
| 5 | Prints all squares. |
| 6 | Prints the even numbers. |
| 7 | Looks up the label for 3. |

## Sample input

```text
numbers = [1, 2, 3, 4, 5, 6]
```

## Expected output

```output
[1, 4, 9, 16, 25, 36]
[2, 4, 6]
odd
```

## Common mistakes

- **Repeating expensive work in the filter**: `line.split(",")` twice splits twice. Use a
  helper or a loop when the expression is complex.
- **Nesting too much**: three levels of `for` in one comprehension is hard to read. Use a
  normal loop.
- **Side effects**: comprehensions should build a value, not print or write files.
- **Forgetting the filter order**: the `if` goes after the `for`, not before it.
- **Collecting too much from Spark**: `collect()` pulls rows into driver memory. Limit
  first.

## Performance tips

- Comprehensions are usually faster than `append` in a loop.
- Use a generator expression `(x for x in items)` when you only need to iterate once and
  want to save memory.
- Filter early with `if` so the expression runs on fewer items.
- In Spark, prefer column functions for row-level work; use comprehensions for the small
  driver-side lists around the job.

## Interview questions

1. Rewrite `[x for x in xs if x > 0]` as a normal loop.
2. What is the difference between a list comprehension and a generator expression?
3. How do you build a dict comprehension?
4. When does a comprehension become a bad idea?
5. Why should you avoid `collect()` before a comprehension on a large DataFrame?

## Practice exercises

```quiz
{
  "question": "What is the result of [x * 2 for x in range(3)]?",
  "options": ["[2, 4, 6]", "[0, 2, 4]", "[1, 2, 3]", "[0, 1, 2]"],
  "answer": 1,
  "explanation": "range(3) yields 0, 1, 2, and each is doubled: [0, 2, 4]."
}
```

```exercise
{
  "title": "Uppercase long words",
  "prompt": "From the list of words, keep only words longer than 3 characters and uppercase them.",
  "starter": "words = [\"spark\", \"is\", \"fast\", \"and\", \"fun\"]\nresult = []\n# use a comprehension",
  "solution": "words = [\"spark\", \"is\", \"fast\", \"and\", \"fun\"]\nresult = [w.upper() for w in words if len(w) > 3]\nprint(result)",
  "explanation": "The filter len(w) > 3 removes short words, and upper() transforms the rest: ['SPARK', 'FAST']."
}
```

## Summary

A comprehension combines a loop, an optional filter and an expression into one line. Use it
for small, clear transformations. In PySpark it shines for column lists and rename maps;
keep the heavy row-level work inside Spark column functions.

See also [Select columns](../../cookbook.html#a-005) — for putting a built list of columns to work in a selection.
