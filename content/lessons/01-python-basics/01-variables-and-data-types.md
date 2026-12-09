---
title: Variables and Data Types
summary: Store values in named variables and understand Python's core data types.
minutes: 12
level: Beginner
tags: [python, basics]
---

## What is it?

A **variable** is a name that points to a value. A **data type** describes what kind of value
it is: a whole number, some text, a list, and so on.

```python
name = "Ada"      # str
age = 36          # int
height = 1.68     # float
is_engineer = True  # bool
```

## Why do we need it?

Every PySpark program is Python first. Columns, rows, configuration values and function
arguments are all Python objects. If you know what type a value has, you know what you can do
with it, and you avoid the most common beginner bug: calling a method on the wrong type.

## A simple real-world example

A retail pipeline receives a row of order data:

- order ID: `"ORD-1042"` → text
- quantity: `3` → whole number
- price: `19.99` → decimal number
- paid: `True` → yes/no

Each value needs the right type before you can calculate `quantity * price`.

## How it works

Python creates the value first, then attaches the name to it.

```python
total = 3 * 19.99
print(total)        # 59.97000000000001
print(type(total))  # <class 'float'>
```

The main built-in types you will use:

| Type | Example | Used for |
| --- | --- | --- |
| `int` | `42` | counts, IDs, years |
| `float` | `3.14` | prices, averages, ratios |
| `str` | `"hello"` | names, codes, JSON |
| `bool` | `True` | flags and conditions |
| `NoneType` | `None` | a missing value |
| `list` | `[1, 2, 3]` | ordered, changeable collections |
| `tuple` | `(1, 2)` | fixed collections |
| `dict` | `{"id": 1}` | key → value lookup |

You can convert between types with `int()`, `float()`, `str()` and `bool()`.

```python
quantity = int("3")      # 3
price = float("19.99")   # 19.99
label = str(quantity)    # "3"
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">19.99</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">float</span></div>
  <div class="flow-row"><span class="flow-box">"19.99"</span><span class="flow-arrow">→ float() →</span><span class="flow-box flow-box-accent">19.99</span></div>
  <figcaption>The value's type decides which operations are allowed. Conversion creates a new value.</figcaption>
</figure>

## PySpark syntax

Spark has its own column types, and they map closely to Python types:

```python
from pyspark.sql import functions as F

df.select(
    F.col("quantity").cast("integer"),
    F.col("price").cast("double"),
    F.col("paid").cast("boolean"),
)
```

In Spark: `integer` ≈ Python `int`, `double` ≈ `float`, `string` ≈ `str`,
`boolean` ≈ `bool`, and `null` ≈ `None`.

## Commonly used code

```python
# Check a type
type(42)              # <class 'int'>

# Convert safely-ish
int("42")             # 42
float("3.5")          # 3.5
str(42)               # "42"

# None is Python's missing value
discount = None
if discount is None:
    discount = 0
```

## Line-by-line explanation

Lines refer to the `## Commonly used code` block above.

| Line | What it does |
| --- | --- |
| 1 | Comment: the block starts by checking a type. |
| 2 | `type(42)` returns `<class 'int'>`; the value is a whole number. |
| 4 | Comment: the block now converts text to numbers. |
| 5 | `int("42")` converts the text `"42"` into the number `42`. |
| 6 | `float("3.5")` converts text into the decimal number `3.5`. |
| 7 | `str(42)` converts the number `42` into the text `"42"`. |
| 9 | Comment: the block now handles a missing value. |
| 10 | `discount = None` stores Python's missing-value marker. |
| 11 | `if discount is None` tests for missing with `is`, not `==`. |
| 12 | Inside the branch, `discount` becomes `0`, a safe fallback. |

## Sample input

```text
quantity = "3"
price = "19.99"
```

## Expected output

```output
quantity: 3 (int)
price: 19.99 (float)
total: 59.97000000000001 (float)
```

## Common mistakes

- **Adding text to a number**: `"3" + 2` raises a `TypeError`. Convert first: `int("3") + 2`.
- **Using `==` for `None`** is allowed, but `is None` is the recommended style.
- **Assuming division returns an int**: `10 / 4` is `2.5`; use `10 // 4` for `2`.
- **Trusting input types**: CSV and JSON values often arrive as strings. Cast them.
- **Shadowing built-ins**: naming a variable `list` or `str` breaks the built-in of the same name.

## Performance tips

- Avoid repeated conversions inside loops; convert once.
- Prefer native types over strings for comparisons and arithmetic.
- In Spark, declare explicit schema types instead of letting inference produce strings.

## Interview questions

1. What is the difference between a list and a tuple?
2. What does `type(10 / 2)` return, and why?
3. How do you check whether a value is `None`?
4. What happens when you call `int("hello")`?
5. Why do CSV columns often arrive as strings in PySpark?

## Practice exercises

```quiz
{
  "question": "What is the type of the value 10 / 4 in Python?",
  "options": ["int", "float", "str", "Decimal"],
  "answer": 1,
  "explanation": "Python's / operator always returns a float: 10 / 4 is 2.5. Use // for integer division."
}
```

```exercise
{
  "title": "Clean up an order value",
  "prompt": "Convert quantity \"3\" and price \"19.99\" to numbers, then print the total with its type.",
  "starter": "quantity = \"3\"\nprice = \"19.99\"\n# convert and calculate here",
  "solution": "quantity = int(\"3\")\nprice = float(\"19.99\")\ntotal = quantity * price\nprint(total, type(total))",
  "explanation": "int() and float() return new numeric values. Multiplying an int by a float gives a float."
}
```

## Summary

Variables give values a name; types decide what those values can do. In PySpark, Python
types and Spark column types sit side by side, so understanding both makes your code
predictable and your bugs easier to find.

See also [DataFrames and Schemas](../04-pyspark-fundamentals/dataframes-and-schemas.html) — for how Python variables hold DataFrames and their schemas once Spark enters the picture.
