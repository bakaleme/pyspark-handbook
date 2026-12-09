---
title: Exception Handling
summary: Catch failures with try, except, else and finally so one bad record cannot crash the whole pipeline.
minutes: 13
level: Beginner
tags: [python, errors, exceptions]
---

## What is it?

An **exception** is an error that interrupts normal execution. **Exception handling** lets
you catch it, decide what to do, and keep going.

```python
try:
    number = int("42")
except ValueError:
    number = 0
```

## Why do we need it?

Real data is messy and real systems fail: a file is missing, a number is malformed, a
network call times out. If one bad row crashes a job that processes a million rows, you lose
the whole run. Handling errors deliberately lets you skip bad records, log them, retry, or
fail with a clear message.

## A simple real-world example

An order feed contains a text amount. Most rows parse, one does not:

```text
A1,120.0
A2,oops
```

The pipeline should keep the good row, report the bad one, and still finish.

## How it works

```python
try:
    value = int("abc")
except ValueError as exc:
    print("bad value:", exc)
else:
    print("parsed", value)
finally:
    print("done")
```

- `try` holds the code that may fail.
- `except` runs only if a matching exception is raised.
- `else` runs when no exception occurred.
- `finally` always runs, even if an exception escaped.

Catch the **most specific** exception you can handle. A bare `except:` also catches
`KeyboardInterrupt` and hides bugs.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">try block</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">exception?</span></div>
  <div class="flow-row"><span class="flow-box">no</span><span class="flow-arrow">→</span><span class="flow-box">else → finally</span></div>
  <div class="flow-row"><span class="flow-box">yes</span><span class="flow-arrow">→</span><span class="flow-box">matching except → finally</span></div>
  <figcaption>finally runs on every path. Use it for cleanup such as closing files.</figcaption>
</figure>

## PySpark syntax

Spark raises its own exceptions, such as `AnalysisException` for a missing table or bad
query plan. You can catch them around reads and queries:

```python
from pyspark.sql.utils import AnalysisException

try:
    df = spark.read.csv("data/missing.csv", header=True)
except AnalysisException as exc:
    print("read failed:", exc)
    df = spark.createDataFrame([], "id string")
```

For bad records inside a file, prefer Spark options over try/except, such as
`mode="PERMISSIVE"` with `columnNameOfCorruptRecord`, or `badRecordsPath`.

## Commonly used code

```python
rows = [("A1", "120.0"), ("A2", "oops")]
total = 0.0
for order_id, raw in rows:
    try:
        total += float(raw)
    except ValueError:
        print(f"skipping bad amount for {order_id}: {raw}")
    finally:
        print(f"checked {order_id}")
print(f"total: {total}")
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Creates two rows, one with a valid amount and one with text. |
| 2 | Starts the running total. |
| 3 | Unpacks each row into an id and a raw amount. |
| 4 | Marks the code that may fail. |
| 5 | Converts the text to a float and adds it to the total. |
| 6 | Catches only conversion errors. |
| 7 | Reports the bad row instead of crashing. |
| 8 | Runs whether the conversion worked or not. |
| 9 | Prints that the row was processed. |
| 10 | Prints the final total. |

## Sample input

```text
rows = [("A1", "120.0"), ("A2", "oops")]
```

## Expected output

```output
checked A1
skipping bad amount for A2: oops
checked A2
total: 120.0
```

## Common mistakes

- **Bare `except:`**: it hides every error, including typos and interrupts.
- **Swallowing errors**: printing and continuing without a record loses data silently. Log
  the row and count skipped records.
- **Catching too broadly**: `except Exception` around a whole job makes debugging hard.
- **Using exceptions for normal flow**: check `if value is not None` when a condition is
  expected.
- **Forgetting cleanup**: use `finally` or a context manager for files and connections.

## Performance tips

- Exceptions are slow. Do not use them inside a tight loop when a simple check works.
- In Spark, handle bad records with reader options instead of a Python try/except per row.
- Log one line per failure, not the whole stack trace for every row.
- Count failures and fail the job at the end if the count is too high.

## Interview questions

1. What is the difference between `except` and `finally`?
2. Why is a bare `except:` considered bad practice?
3. How do you re-raise an exception after logging it?
4. Which Spark exception appears when a column does not exist?
5. How would you handle corrupt CSV records in Spark?

## Practice exercises

```quiz
{
  "question": "Which block always runs, whether or not an exception occurred?",
  "options": ["try", "except", "else", "finally"],
  "answer": 3,
  "explanation": "finally runs on every path: success, handled error, or an exception that escapes."
}
```

```exercise
{
  "title": "Safe divide",
  "prompt": "Write safe_divide(a, b) that returns a / b, or None when b is zero.",
  "starter": "def safe_divide(a, b):\n    # handle division by zero\n    pass\n\nprint(safe_divide(10, 2))\nprint(safe_divide(10, 0))",
  "solution": "def safe_divide(a, b):\n    try:\n        return a / b\n    except ZeroDivisionError:\n        return None\n\nprint(safe_divide(10, 2))\nprint(safe_divide(10, 0))",
  "explanation": "ZeroDivisionError is caught only for the division, and the function returns None instead of crashing."
}
```

## Summary

Use `try`/`except` to handle failures you can act on, `else` for the success path and
`finally` for cleanup. Catch specific exceptions, log what you skipped, and prefer Spark's
built-in bad-record options for messy data. A pipeline that fails loudly and cleanly is
better than one that silently drops rows.

See also [Error handling: bad parses and failing reads](../../cookbook.html#l-006) — for handling bad parses and failing reads in real jobs.
