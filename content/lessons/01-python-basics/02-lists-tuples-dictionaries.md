---
title: Lists, Tuples and Dictionaries
summary: Use Python's three workhorse collections to store ordered rows, fixed pairs and key-value lookups.
minutes: 14
level: Beginner
tags: [python, collections, basics]
---

## What is it?

Python has three collections you will use every day:

- A **list** is ordered and changeable: `[1, 2, 3]`.
- A **tuple** is ordered but fixed: `(1, 2)`.
- A **dict** maps keys to values: `{"id": 1}`.

```python
ids = ["A1", "A2"]        # list
point = (40.7, -74.0)     # tuple
prices = {"A1": 120.0}    # dict
```

## Why do we need it?

Data work is mostly moving collections of records. A row can be a tuple, a batch of rows can
be a list, and a record with named fields can be a dict. Choosing the right collection makes
your code shorter and safer. It also decides whether you can change the data in place.

## A simple real-world example

An order system keeps one record per order:

- a list of order rows, because new orders arrive all the time
- a tuple for a latitude/longitude pair, because the two values belong together
- a dict for settings such as `{"currency": "USD"}`, because you look values up by name

## How it works

Lists and tuples are **sequences**: you reach items by position, starting at `0`.
Dicts are **mappings**: you reach values by key.

```python
row = ("A1", 120.0)
print(row[0])          # A1
print(row[1])          # 120.0
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">list [ ]</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">ordered, changeable</span></div>
  <div class="flow-row"><span class="flow-box">tuple ( )</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">ordered, fixed</span></div>
  <div class="flow-row"><span class="flow-box">dict { }</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">key → value</span></div>
  <figcaption>The brackets tell you the type at a glance. The type tells you what you can do with it.</figcaption>
</figure>

Common operations:

| Operation | List | Tuple | Dict |
| --- | --- | --- | --- |
| Index by position | `x[0]` | `x[0]` | no |
| Look up by key | no | no | `x["id"]` |
| Add an item | `x.append(v)` | no | `x["k"] = v` |
| Change an item | `x[0] = v` | no | `x["k"] = v` |
| Keep insertion order | yes | yes | yes (since Python 3.7) |

## PySpark syntax

Spark's `Row` behaves like both a tuple and a dict. Lists and dicts also show up as
arguments to DataFrame methods:

```python
from pyspark.sql import Row

row = Row(id="A1", amount=120.0)
print(row["id"], row.amount)                 # dict-like and attribute access

df.select(["id", "amount"])                  # list of column names
df.withColumnsRenamed({"amount": "total"})   # dict: old name -> new name
```

## Commonly used code

```python
rows = [("A1", 120.0), ("A2", 80.5)]
ids = [row[0] for row in rows]
rows.append(("A3", 45.0))
total = sum(row[1] for row in rows)
config = {"currency": "USD"}
config["tax"] = 0.08
print(ids, total, config["currency"])
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates a list that holds two tuples. |
| 2 | Builds a new list from the first item of each tuple. |
| 3 | Adds a third tuple. Lists are mutable, so this works. |
| 4 | Adds the second item of every tuple. Tuples are read-only but can be iterated. |
| 5 | Creates a dict with one key. |
| 6 | Adds a second key by assignment. |
| 7 | Prints the ids, the total and one dict value. |

## Sample input

```text
rows = [("A1", 120.0), ("A2", 80.5)]
config = {"currency": "USD"}
```

## Expected output

```output
['A1', 'A2'] 245.5 USD
```

## Common mistakes

- **Index out of range**: `row[3]` on a two-item tuple raises `IndexError`.
- **Changing a tuple**: `point[0] = 1` raises `TypeError`. Use a list if it must change.
- **Missing dict key**: `config["country"]` raises `KeyError`. Use `config.get("country", "US")`.
- **Sharing a list**: `b = a` copies the reference, not the list. Use `b = a.copy()`.
- **Using a list as a dict key**: lists are unhashable. Tuples are fine.

## Performance tips

- Looking up a dict key is fast on average; scanning a list is not.
- Use tuples for fixed records; they use less memory than lists.
- Avoid growing a list one item at a time in a hot loop when you can build it with a
  comprehension.
- In Spark, keep column lists and rename maps small and reuse them.

## Interview questions

1. When would you use a tuple instead of a list?
2. What happens if you use a list as a dictionary key?
3. How do you safely read a key that may not exist?
4. Does a dict preserve insertion order?
5. How does a Spark `Row` behave like a tuple and a dict?

## Practice exercises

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

Lists hold ordered, changeable items. Tuples hold ordered, fixed items. Dicts map keys to
values. In PySpark you will pass lists of columns, dicts of renames and `Row` objects that
act like both, so knowing these three collections well pays off everywhere.

See also [Create a DataFrame from a list of Rows](../../cookbook.html#a-001) — to see lists of rows become a DataFrame.
