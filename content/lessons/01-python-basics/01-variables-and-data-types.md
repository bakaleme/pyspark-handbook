---
title: Variables and Data Types
summary: Store values in named variables and understand Python's core data types.
minutes: 12
level: Beginner
tags: [python, basics]
---

## What is it?

A **variable** is a name that points to a value. A **data type** describes what kind of value it is: a whole number, text, a list, and so on.

## Example

A retail pipeline receives an order: id `"ORD-1042"`, quantity `3`, price `19.99`, and paid `True`. Each value needs the right type before you can calculate `quantity * price`.

## How it works

- Python creates the value first, then attaches the name to it. `type(x)` tells you what kind of value it is.
- Common types: `int` for counts and IDs, `float` for prices and ratios, `str` for names and codes, `bool` for flags, `NoneType` for a missing value, plus `list`, `tuple` and `dict`.
- Convert between types with `int()`, `float()`, `str()` and `bool()`. Conversion creates a new value.
- Spark column types map closely: `integer` is like `int`, `double` like `float`, `string` like `str`, `boolean` like `bool`, and `null` like `None`.

## Code

Read two text values, convert them to numbers, and calculate the total.

```python
quantity = "3"
price = "19.99"

quantity = int(quantity)
price = float(price)
total = quantity * price

print(f"quantity: {quantity} ({type(quantity).__name__})")
print(f"price: {price} ({type(price).__name__})")
print(f"total: {total} ({type(total).__name__})")
```

| Line | What it does |
| --- | --- |
| 1 | Stores the quantity as text. |
| 2 | Stores the price as text. |
| 4 | Converts the quantity to an `int`. |
| 5 | Converts the price to a `float`. |
| 6 | Multiplies the numbers; the result is a `float`. |
| 8-10 | Prints each value with its type name. |

Expected output:

```output
quantity: 3 (int)
price: 19.99 (float)
total: 59.97 (float)
```

## Common mistakes

- **Adding text to a number**: `"3" + 2` raises a `TypeError`. Convert first: `int("3") + 2`.
- **Using `==` for `None`**: it works, but `is None` is the recommended style.
- **Assuming division returns an int**: `10 / 4` is `2.5`; use `10 // 4` for `2`.
- **Trusting input types**: CSV and JSON values often arrive as strings. Cast them.

## Practice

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

Variables give values a name; types decide what those values can do. In PySpark, Python types and Spark column types sit side by side.

See also [DataFrames and Schemas](../04-pyspark-fundamentals/dataframes-and-schemas.html) — for how Python variables hold DataFrames and their schemas once Spark enters the picture.
