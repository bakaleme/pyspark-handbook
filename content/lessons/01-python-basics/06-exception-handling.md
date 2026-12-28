---
title: Exception Handling
summary: Catch failures with try, except, else and finally so one bad record cannot crash the whole pipeline.
minutes: 13
level: Beginner
tags: [python, errors, exceptions]
---

## What is it?

An **exception** is an error that interrupts normal execution. **Exception handling** catches it with `try` and `except`, decides what to do, and lets the program continue.

## Example

An order feed contains a text amount. One row is valid, one says `"oops"`. The pipeline should keep the good row, report the bad one, and still finish.

## How it works

- `try` holds code that may fail.
- `except` runs only if a matching exception is raised.
- `else` runs when no exception occurred.
- `finally` always runs, even if an exception escaped.

Catch the **most specific** exception you can handle. A bare `except:` also catches `KeyboardInterrupt` and hides bugs. In Spark, catch errors such as `AnalysisException` around reads and queries; for corrupt records inside files, use reader options such as `mode="PERMISSIVE"` or `badRecordsPath`.

## Code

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

Expected output:

```output
checked A1
skipping bad amount for A2: oops
checked A2
total: 120.0
```

## Common mistakes

- **Bare `except:`**: it hides every error, including typos and interrupts.
- **Swallowing errors**: printing and continuing without a record loses data silently. Log the row and count skipped records.
- **Catching too broadly**: `except Exception` around a whole job makes debugging hard.
- **Using exceptions for normal flow**: check `if value is not None` when a condition is expected.

## Practice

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

Use `try`/`except` for failures you can act on, `else` for the success path and `finally` for cleanup. Catch specific exceptions, log what you skipped, and prefer Spark's bad-record options for messy data.

See also [Error handling: bad parses and failing reads](../../cookbook.html#l-006) — for handling bad parses and failing reads in real jobs.
