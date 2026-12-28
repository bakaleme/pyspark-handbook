---
title: Lists, Tuples and Dictionaries
summary: Use Python's three workhorse collections to store ordered rows, fixed pairs and key-value lookups.
minutes: 14
level: Beginner
tags: [python, collections, basics]
---

## What is it?

Python's three workhorse collections are lists, tuples and dicts. A **list** is ordered and changeable, a **tuple** is ordered and fixed, and a **dict** maps keys to values.

## Example

An order system keeps new orders in a list, a latitude/longitude pair in a tuple, and settings such as `{"currency": "USD"}` in a dict. Each shape matches how the data is used.

## How it works

- Lists and tuples are **sequences**: you reach items by position, starting at `0`. A tuple cannot be changed after creation.
- Dicts are **mappings**: you reach values by key. `dict.get(key, default)` avoids a `KeyError`.
- All three keep insertion order in modern Python.
- Spark's `Row` acts like both a tuple and a dict. Spark methods also take lists of columns and dicts such as rename maps.

## Code

```python
rows = [("A1", 120.0), ("A2", 80.5)]
ids = [row[0] for row in rows]
rows.append(("A3", 45.0))
total = sum(row[1] for row in rows)
config = {"currency": "USD"}
config["tax"] = 0.08
print(ids, total, config["currency"])
```

| Line | What it does |
| --- | --- |
| 1 | Creates a list that holds two tuples. |
| 2 | Builds a new list from the first item of each tuple. |
| 3 | Adds a third tuple. Lists are mutable, so this works. |
| 4 | Adds the second item of every tuple. |
| 5 | Creates a dict with one key. |
| 6 | Adds a second key by assignment. |
| 7 | Prints the ids, the total and one dict value. |

Expected output:

```output
['A1', 'A2'] 245.5 USD
```

## Common mistakes

- **Index out of range**: `row[3]` on a two-item tuple raises `IndexError`.
- **Changing a tuple**: `point[0] = 1` raises `TypeError`. Use a list if it must change.
- **Missing dict key**: `config["country"]` raises `KeyError`. Use `config.get("country", "US")`.
- **Sharing a list**: `b = a` copies the reference, not the list. Use `b = a.copy()`.

## Practice

```quiz
{
  "question": "Which collection type cannot be changed after it is created?",
  "options": ["list", "tuple", "dict", "None of them"],
  "answer": 1,
  "explanation": "A tuple is immutable. Lists and dicts can be changed in place."
}
```

```exercise
{
  "title": "Total orders per customer",
  "prompt": "Given a list of (customer, amount) tuples, build a dict that maps each customer to the total amount.",
  "starter": "orders = [(\"c1\", 10.0), (\"c2\", 5.0), (\"c1\", 2.5)]\ntotals = {}\n# fill totals here",
  "solution": "orders = [(\"c1\", 10.0), (\"c2\", 5.0), (\"c1\", 2.5)]\ntotals = {}\nfor customer, amount in orders:\n    totals[customer] = totals.get(customer, 0) + amount\nprint(totals)",
  "explanation": "dict.get(key, 0) returns 0 for a new customer, then each amount is added to the running total."
}
```

## Summary

Lists hold ordered, changeable items; tuples hold fixed items; dicts map keys to values. In PySpark you pass lists of columns, dicts of renames and `Row` objects that act like both.

See also [Create a DataFrame from a list of Rows](../../cookbook.html#a-001) — to see lists of rows become a DataFrame.
