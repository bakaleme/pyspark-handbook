---
title: Python Interview Questions
summary: The Python questions data engineering interviews actually ask, with model answers.
minutes: 25
level: Interview
tags: [interview, python, fundamentals]
---

## What is it?

Python interview questions check whether you understand the language well enough to write reliable data code. Topics: mutable vs immutable objects, `is` vs `==`, containers, generators, functions, exceptions, copying and hashing.

## Example

An interviewer asks why `def add_total(amounts, totals=[])` returns `[30]` then `[30, 5]`; you explain that the default list is created once and shared.

## How it works

Answer with the direct answer, the mechanism and one edge case.

1. **`is` vs `==`, list vs tuple.** `==` compares values; `is` compares identity and is for `None`, `True`, `False`. Lists are mutable; tuples are immutable and hashable when every item is hashable, so they can be dict keys.
2. **Mutable defaults and copying.** `def f(x=[])` creates one list at definition time shared by every call; use `None` and create the list inside. A shallow copy shares nested objects; `copy.deepcopy()` copies recursively.
3. **Generators and function tools.** A list comprehension builds all items in memory; a generator yields lazily in constant memory. `*args` is a tuple, `**kwargs` a dict. A decorator returns a wrapper (`functools.wraps` keeps name and docstring); a context manager implements `__enter__`/`__exit__` for cleanup with `with`.
4. **Hashing and complexity.** Dict keys need a stable hash and equality: strings, numbers and tuples of hashables work; lists and dicts do not. List membership is O(n); set membership is O(1) on average.
5. **GIL and Spark.** CPython's GIL lets one thread run Python bytecode at a time; threads help I/O, CPU work needs processes or native code. Spark runs Python workers as separate processes, which is why a UDF is slower than a built-in JVM function. `collect()` returns `Row` objects usable by index or field name; only collect small results.
6. **Sorting.** `sorted(rows, key=lambda r: r["amount"], reverse=True)` returns a new list highest first. The original is unchanged and the sort is stable.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Defines a helper that keeps one record per key. |
| 2 | Creates a dict to remember the last record seen for each key. |
| 3-4 | Iterates over the records and overwrites the entry for a key, so the last record wins. |
| 5 | Returns only the values: one record per key. |
| 7-10 | Defines `batch_total`; `running=None` avoids the shared mutable default bug. |
| 8 | Creates a fresh list for each call that does not pass `running`. |
| 9 | Adds the sum of this batch to the list. |
| 12-16 | Builds three sample orders as a list of dicts. |
| 18 | Deduplicates by customer, keeping the last order per customer. |
| 19 | Sorts by amount, highest first; `sorted` returns a new list and is stable. |
| 20-21 | Each call gets its own list, so the outputs are `[30]` and `[5]`. |
| 22 | Shows that the result has two records and that each is a dict. |

Expected output:

```output
[{'order_id': 'O-2', 'customer': 'C-2', 'amount': 80.0}, {'order_id': 'O-3', 'customer': 'C-1', 'amount': 45.0}]
[30]
[5]
2 True
```

## Common mistakes

- **Using `is` to compare values.** `is` checks identity; use `==` for values and keep `is` for `None`.
- **Using a mutable default argument.** `def f(items=[])` shares one list across calls.
- **Shallow-copying nested data.** `copy.copy()` shares inner objects; use `copy.deepcopy()` when nested values must not change together.
- **Catching every exception.** `except Exception: pass` hides real failures. Also `/` returns a float, and shadowing `list` or `dict` breaks built-ins.

## Practice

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

Python interviews reward precise language: mutable vs immutable, identity vs equality, lazy vs eager, shared vs copied. Name the mechanism and one edge case.

See also [Iterators and Generators](../01-python-basics/iterators-and-generators.html) — for a favourite advanced Python interview topic.
