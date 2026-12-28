---
title: List Comprehensions
summary: Build lists, dicts and sets in one readable line with expressions, loops and filters.
minutes: 11
level: Beginner
tags: [python, comprehensions, collections]
---

## What is it?

A **list comprehension** builds a new list from an iterable in one expression: `[n * n for n in [1, 2, 3]]` gives `[1, 4, 9]`. The same idea works for dicts and sets.

## Example

You read raw CSV lines and want only the valid prices, turning `"A1,120.0"` into `120.0` and skipping malformed rows.

## How it works

- The general form is `[expression for item in iterable if condition]`.
- Each item passes through the filter first. Only items where the condition is true are transformed by the expression.
- The results are collected into a new list, dict or set.
- In PySpark, comprehensions are useful for driver-side lists: choosing columns, building rename maps, or reading a few collected rows.

## Code

```python
numbers = [1, 2, 3, 4, 5, 6]
squares = [n * n for n in numbers]
evens = [n for n in numbers if n % 2 == 0]
labels = {n: ("even" if n % 2 == 0 else "odd") for n in numbers}
print(squares)
print(evens)
print(labels[3])
```

| Line | What it does |
| --- | --- |
| 1 | Creates the source list. |
| 2 | Squares every number and collects the results. |
| 3 | Keeps only numbers divisible by two. |
| 4 | Builds a dict where each key is a number and each value is a label. |
| 5 | Prints all squares. |
| 6 | Prints the even numbers. |
| 7 | Looks up the label for 3. |

Expected output:

```output
[1, 4, 9, 16, 25, 36]
[2, 4, 6]
odd
```

## Common mistakes

- **Repeating expensive work in the filter**: `line.split(",")` in both the condition and the expression splits twice. Use a helper or a loop when it is complex.
- **Nesting too much**: three levels of `for` in one comprehension is hard to read. Use a normal loop.
- **Forgetting the filter position**: the `if` goes after the `for`, not before it.
- **Collecting too much from Spark**: `collect()` pulls rows into driver memory. Limit first.

## Practice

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

A comprehension combines a loop, an optional filter and an expression in one line. Use it for small, clear driver-side transformations; keep row-level work inside Spark column functions.

See also [Select columns](../../cookbook.html#a-005) — for putting a built list of columns to work in a selection.
