---
title: Functions and Lambda
summary: Package logic into reusable functions and pass small anonymous functions around.
minutes: 13
level: Beginner
tags: [python, functions, lambda]
---

## What is it?

A **function** is a named block of code that takes inputs, does work and returns a result. A **lambda** is a small unnamed function written in one expression.

## Example

A shop applies tax to every price. One `with_tax` function replaces ten copies of `price * 1.1`, so a rate change touches one line.

## How it works

1. Python binds the arguments to the parameter names.
2. It runs the body.
3. It returns the value given to `return`, or `None` if there is no `return`.

- Defaults give a parameter a fallback: `def with_tax(price, rate=0.1)`.
- Functions are objects: you can store them in variables and pass them as arguments.
- Spark accepts plain functions and lambdas, but built-in column functions are faster than Python UDFs.

## Code

```python
def with_tax(amount, rate=0.1):
    return amount * (1 + rate)

prices = [10.0, 20.0]
totals = [with_tax(p) for p in prices]
discounted = list(map(lambda p: p * 0.9, prices))
print(totals, discounted)
```

| Line | What it does |
| --- | --- |
| 1 | Defines a function with one required argument and one default argument. |
| 2 | Returns the amount plus tax. |
| 4 | Creates a list of prices. |
| 5 | Calls the function for each price and collects the results. |
| 6 | Passes a lambda to `map` to apply a 10% discount, then turns the result into a list. |
| 7 | Prints both result lists. |

Expected output:

```output
[11.0, 22.0] [9.0, 18.0]
```

## Common mistakes

- **Forgetting `return`**: the function returns `None` and the caller gets nothing.
- **Mutable default arguments**: `def add(item, bucket=[])` reuses the same list on every call. Use `bucket=None` and create a list inside.
- **Overusing lambdas**: if the logic needs a name or several lines, use `def`.
- **Slow UDFs in Spark**: Python UDFs move data between the JVM and Python. Prefer `F.col("amount") * 1.1` when a built-in exists.

## Practice

```quiz
{
  "question": "What does a Python function return when it has no return statement?",
  "options": ["An empty string", "None", "0", "It raises an error"],
  "answer": 1,
  "explanation": "Python returns None implicitly when a function ends without a return statement."
}
```

```exercise
{
  "title": "Normalize a list of names",
  "prompt": "Write a function normalize(name) that strips spaces and title-cases the name, then apply it to every item in names.",
  "starter": "names = [\"  ada lovelace \", \"GRACE HOPPER\"]\n# write normalize and apply it",
  "solution": "def normalize(name):\n    return name.strip().title()\n\nnames = [\"  ada lovelace \", \"GRACE HOPPER\"]\ncleaned = [normalize(n) for n in names]\nprint(cleaned)",
  "explanation": "strip() removes surrounding spaces and title() capitalizes each word. The comprehension applies the function to every name."
}
```

## Summary

Functions turn repeated logic into a named, reusable unit; lambdas are short functions passed inline. Spark accepts both, but built-in column functions are faster than Python UDFs.

See also [Reusable transformation functions](../../cookbook.html#l-005) — to package repeated logic as reusable transformation functions.
