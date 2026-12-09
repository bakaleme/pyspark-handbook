---
title: Functions and Lambda
summary: Package logic into reusable functions and pass small anonymous functions around.
minutes: 13
level: Beginner
tags: [python, functions, lambda]
---

## What is it?

A **function** is a named block of code that takes inputs, does work and returns a result.
A **lambda** is a tiny unnamed function written in one expression.

```python
def double(x):
    return x * 2

double(5)          # 10
(lambda x: x * 2)(5)  # 10
```

## Why do we need it?

Functions stop you from repeating the same logic. They also give names to ideas, which makes
code easier to read and test. Lambda functions are handy when a function is short and used
once, especially when you pass it to another function such as `map` or a Spark
transformation.

## A simple real-world example

A shop applies tax to every price. Instead of writing `price * 1.1` in ten places, you write
one `with_tax` function. If the tax rate changes, you edit one line.

```python
def with_tax(price, rate=0.1):
    return price * (1 + rate)

with_tax(20.0)        # 22.0
with_tax(20.0, 0.2)   # 24.0
```

## How it works

When you call a function, Python:

1. binds the arguments to the parameter names,
2. runs the body,
3. returns the value after `return` (or `None` if there is no `return`).

```python
def greet(name, greeting="Hello"):
    return f"{greeting}, {name}!"

greet("Ada")                 # Hello, Ada!
greet("Ada", greeting="Hi")   # Hi, Ada!
```

Functions are **objects**. You can store them in variables and pass them as arguments:

```python
def apply(fn, value):
    return fn(value)

apply(len, "spark")   # 5
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">arguments</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">function</span><span class="flow-arrow">→</span><span class="flow-box">return value</span></div>
  <figcaption>A function is a reusable machine: inputs go in, one output comes out.</figcaption>
</figure>

## PySpark syntax

Spark accepts plain functions and lambdas in many places. Prefer built-in column
functions; use Python functions when you truly need custom logic.

```python
from pyspark.sql import functions as F

def with_tax(amount, rate=0.1):
    return amount * (1 + rate)

tax_udf = F.udf(with_tax, "double")
df.withColumn("total", tax_udf(F.col("amount")))

rdd.map(lambda x: x * 2)
```

## Commonly used code

```python
def with_tax(amount, rate=0.1):
    return amount * (1 + rate)

prices = [10.0, 20.0]
totals = [with_tax(p) for p in prices]
discounted = list(map(lambda p: p * 0.9, prices))
print(totals, discounted)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Defines a function with one required argument and one default argument. |
| 2 | Returns the amount plus tax. |
| 3 | Blank line that separates the definition from the code using it. |
| 4 | Creates a list of prices. |
| 5 | Calls the function for each price and collects the results. |
| 6 | Passes a lambda to `map` to apply a 10% discount, then turns the result into a list. |
| 7 | Prints both result lists. |

## Sample input

```text
prices = [10.0, 20.0]
tax rate = 10%
```

## Expected output

```output
[11.0, 22.0] [9.0, 18.0]
```

## Common mistakes

- **Forgetting `return`**: the function returns `None` and the caller gets nothing.
- **Mutable default arguments**: `def add(item, bucket=[])` reuses the same list on every
  call. Use `bucket=None` and create a list inside.
- **Shadowing a built-in**: naming a function `sum` or `map` breaks the built-in name.
- **Overusing lambdas**: if the logic needs a name, comments or several lines, use `def`.
- **Slow UDFs in Spark**: Python UDFs move data between the JVM and Python. Prefer
  `F.col("amount") * 1.1` when a built-in exists.

## Performance tips

- Keep functions small and pure: same input, same output, no hidden state.
- Prefer built-in Spark functions over Python UDFs, especially on large data.
- A lambda passed to `map` is fine in driver code, but avoid calling Python functions per
  row in a Spark job without measuring.
- Avoid creating a new UDF object inside a loop.

## Interview questions

1. What is the difference between a function and a lambda?
2. Why is a mutable default argument dangerous?
3. What does a function return if it has no `return` statement?
4. Can a function be passed as an argument? Give an example.
5. Why can a Python UDF be slower than a built-in Spark function?

## Practice exercises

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

Functions turn repeated logic into a named, reusable unit. Lambdas are short functions you
pass inline. Spark accepts both, but built-in column functions are faster than Python UDFs.
Write a `def` when the logic deserves a name, and a lambda when it is a one-line helper.

See also [Reusable transformation functions](../../cookbook.html#l-005) — to package repeated logic as reusable transformation functions.
