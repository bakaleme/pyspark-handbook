---
title: Python Interview Questions
summary: The Python questions data engineering interviews actually ask, with model answers.
minutes: 25
level: Interview
tags: [interview, python, fundamentals]
---

## What is it?

Python interview questions check whether you understand the language well enough to write
reliable data code. The usual topics are:

- mutable vs immutable objects
- `is` vs `==`
- lists vs tuples vs sets vs dicts
- comprehensions and generators
- functions, lambdas and default arguments
- exceptions and context managers
- copying, sorting and hashing

## Why do we need it?

Every PySpark job is Python first. Your driver code builds DataFrames, reads config,
validates arguments and handles errors. Interviewers use Python questions to see whether
your code will fail on the third call of a function or under a large file. Strong Python
knowledge also helps you avoid slow UDFs and memory-heavy `collect()` calls.

## A simple real-world example

A pipeline function keeps a list of totals between calls:

```python
def add_total(amounts, totals=[]):
    totals.append(sum(amounts))
    return totals

print(add_total([10, 20]))   # [30]
print(add_total([5]))        # [30, 5]  ← unexpected!
```

The default list is created once, when the function is defined. Every call shares it. In an
interview, spotting this bug quickly shows you understand how Python evaluates defaults.

## How it works

An interviewer usually asks a short question, then follows up with "why?" and "what happens
if?". Answer in three parts: the direct answer, the mechanism behind it, and one edge case.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Question</span><span class="flow-arrow">→</span><span class="flow-box">Mechanism</span><span class="flow-arrow">→</span><span class="flow-box">Edge case</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Complete answer</span></div>
  <figcaption>A strong answer names the mechanism and the edge case, not only the result.</figcaption>
</figure>

Most follow-up questions test one of three things:

| Follow-up | What the interviewer checks |
| --- | --- |
| "What if the input is empty?" | Defensive thinking |
| "Is it fast for a million rows?" | Complexity and memory awareness |
| "How would you test it?" | Engineering maturity |

## PySpark syntax

Python knowledge shows up directly when you work with DataFrames:

```python
from pyspark.sql import functions as F

rows = [("Ada", 36), ("Grace", 45)]
df = spark.createDataFrame(rows, ["name", "age"])

# Row objects work like tuples and like dicts by field name
for row in df.collect():
    print(row["name"], row.age)

# Prefer column expressions over Python loops
df.withColumn("next_age", F.col("age") + 1).show()
```

`collect()` returns a list of `Row` objects, so normal Python tools (sorting, unpacking,
dictionary access) apply. But moving data to the driver is expensive, so do it only for
small results.

## Commonly used code

```python
def dedupe_last(records, key):
    seen = {}
    for record in records:
        seen[key(record)] = record
    return list(seen.values())

def batch_total(amounts, running=None):
    running = running if running is not None else []
    running.append(sum(amounts))
    return running

orders = [
    {"order_id": "O-1", "customer": "C-1", "amount": 120.0},
    {"order_id": "O-2", "customer": "C-2", "amount": 80.0},
    {"order_id": "O-3", "customer": "C-1", "amount": 45.0},
]

latest = dedupe_last(orders, key=lambda row: row["customer"])
print(sorted(latest, key=lambda row: row["amount"], reverse=True))
print(batch_total([10, 20]))
print(batch_total([5]))
print(len(latest), isinstance(latest[0], dict))
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Defines a helper that keeps one record per key. |
| 2 | Creates a dict to remember the last record seen for each key. |
| 3–4 | Iterates over the records and overwrites the entry for a key, so the last record wins. |
| 5 | Returns only the values: one record per key. |
| 7–10 | Defines `batch_total`; `running=None` avoids the shared mutable default bug. |
| 8 | Creates a fresh list for each call that does not pass `running`. |
| 9 | Adds the sum of this batch to the list. |
| 12–16 | Builds three sample orders as a list of dicts. |
| 18 | Deduplicates by customer, keeping the last order per customer. |
| 19 | Sorts by amount, highest first; `sorted` returns a new list and is stable. |
| 20–21 | Each call gets its own list, so the outputs are `[30]` and `[5]`. |
| 22 | Shows that the result has two records and that each is a dict. |

## Sample input

```text
orders = [
  {"order_id": "O-1", "customer": "C-1", "amount": 120.0},
  {"order_id": "O-2", "customer": "C-2", "amount": 80.0},
  {"order_id": "O-3", "customer": "C-1", "amount": 45.0}
]
```

## Expected output

```output
[{'order_id': 'O-2', 'customer': 'C-2', 'amount': 80.0}, {'order_id': 'O-3', 'customer': 'C-1', 'amount': 45.0}]
[30]
[5]
2 True
```

## Common mistakes

- **Using `is` to compare values.** `is` compares identity. Use `==` for values; use
  `is None` for the singleton `None`.
- **Mutable default arguments.** `def f(items=[])` shares one list across calls.
- **Mutating a list while iterating over it.** Iterate over a copy: `for x in items[:]`.
- **Shallow copies of nested data.** `copy.copy()` copies the outer container only; use
  `copy.deepcopy()` when nested objects must not be shared.
- **Catching every exception.** `except Exception: pass` hides real failures. Catch what
  you can handle.
- **Assuming `10 / 2` is an int.** `/` always returns a float; use `//` for floor division.
- **Shadowing built-ins.** Naming a variable `list`, `dict` or `str` breaks the built-in.

## Performance tips

- Use a generator (`(...)` instead of `[...]`) when you stream a huge file.
- Use a `set` or `dict` for membership checks; a list lookup is O(n).
- Prefer built-in functions (`sum`, `min`, `sorted`) over hand-written loops.
- Bind globals to local variables inside hot loops.
- Profile before optimizing: `python -m cProfile script.py`.
- In Spark, keep Python work on small driver-side objects; use Spark functions for data.

## Interview questions

**1. What is the difference between a list and a tuple?**

A list is mutable, so you can append or change items. A tuple is immutable, so it is fixed
after creation and can be used as a dict key if all its items are hashable. Tuples are a good
choice for records that must not change; lists are for collections you keep editing.

**2. When should you use `is` instead of `==`?**

Use `==` to compare values and `is` to compare identity, mainly against singletons such as
`None`, `True` and `False`. Two equal strings may or may not be the same object, so
`"abc" is "abc"` is an implementation detail, not a guarantee.

**3. Why is `def f(x=[])` dangerous?**

The default list is created once at function definition and reused on every call. If the
function mutates it, later calls see earlier data. Use `None` as the default and create the
list inside the function.

**4. What is the difference between a shallow copy and a deep copy?**

A shallow copy creates a new outer container but shares the inner objects. A deep copy
recursively copies everything. With nested dicts, changing a nested value in the shallow
copy also changes the original.

**5. Generator vs list comprehension?**

A list comprehension builds the whole result in memory. A generator produces items lazily,
one at a time, so it uses constant memory and can stop early. Use a generator for large or
infinite streams, and a list when you need to index or reuse the result.

**6. What are `*args` and `**kwargs`?**

They let a function accept extra positional and keyword arguments. `*args` arrives as a
tuple and `**kwargs` as a dict. They are useful for wrappers, decorators and configuration
passing.

**7. What is the GIL, and why does it matter for Spark?**

The global interpreter lock lets only one thread run Python bytecode at a time in CPython.
Threads still help with I/O, but CPU-heavy Python work needs processes or native code. Spark
runs many Python workers as separate processes, which is one reason a UDF is slower than a
built-in JVM function.

**8. What makes a dict key hashable?**

A key needs a stable hash and equality. Immutable types such as strings, numbers and tuples
of hashables work. Lists and dicts do not, because they can change after being inserted.

**9. What does `sorted(rows, key=lambda r: r["amount"], reverse=True)` do?**

It returns a new list sorted by the key function, highest amount first. The original list is
unchanged, and the sort is stable: equal amounts keep their input order.

**10. How does a decorator work?**

A decorator is a function that takes a function and returns a new function, usually a
wrapper. `@timer` is shorthand for `f = timer(f)`. `functools.wraps` preserves the original
name and docstring.

**11. What is a context manager?**

An object with `__enter__` and `__exit__`, used with `with`. It guarantees cleanup, such as
closing a file even when an exception is raised.

**12. Why is `list` membership O(n) but `set` membership O(1)?**

A list checks items one by one. A set hashes the value and jumps to a bucket, so lookup
does not grow with the number of items on average.

## Practice exercises

```quiz
{
  "question": "What is printed by: def f(x=[]): x.append(1); return x  →  f(); f()?",
  "options": ["[1] then [1]", "[1] then [1, 1]", "[1] then [2]", "An error"],
  "answer": 1,
  "explanation": "The default list is created once, so both calls mutate the same list. Use None as the default to avoid this."
}
```

```exercise
{
  "title": "Deduplicate while keeping the last record",
  "prompt": "Given a list of order dicts, keep only the last order for each customer_id. Return a list ordered by customer_id.",
  "starter": "orders = [\n    {\"order_id\": 1, \"customer_id\": \"C-1\", \"amount\": 10},\n    {\"order_id\": 2, \"customer_id\": \"C-2\", \"amount\": 20},\n    {\"order_id\": 3, \"customer_id\": \"C-1\", \"amount\": 30},\n]\n# keep the last order per customer here",
  "solution": "orders = [\n    {\"order_id\": 1, \"customer_id\": \"C-1\", \"amount\": 10},\n    {\"order_id\": 2, \"customer_id\": \"C-2\", \"amount\": 20},\n    {\"order_id\": 3, \"customer_id\": \"C-1\", \"amount\": 30},\n]\nlatest = {}\nfor order in orders:\n    latest[order[\"customer_id\"]] = order\nresult = sorted(latest.values(), key=lambda o: o[\"customer_id\"])\nprint(result)",
  "explanation": "A dict keyed by customer keeps one record per customer; assigning again overwrites the old record, so the last one wins."
}
```

## Summary

Python interviews reward precise language: mutable vs immutable, identity vs equality,
lazy vs eager, shared vs copied. Answer with the mechanism and one edge case. In PySpark,
the same questions explain real bugs: a shared mutable default in driver code, a slow
membership check in a loop, or an accidental `collect()` that moves a huge table to memory.

See also [Iterators and Generators](../01-python-basics/iterators-and-generators.html) — for a favourite advanced Python interview topic.
