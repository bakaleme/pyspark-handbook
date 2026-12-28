---
title: Loops and Conditions
summary: Repeat work with for and while loops, and make decisions with if, elif and else.
minutes: 14
level: Beginner
tags: [python, loops, control-flow]
---

## What is it?

**Conditions** choose a path with `if`, `elif` and `else`. **Loops** repeat a block with `for` over a collection or `while` until a condition changes.

## Example

A shipping rule checks each order status: paid orders ship, pending orders get a reminder, and everything else is cancelled.

## How it works

- An `if` block runs when its condition is **truthy**. `0`, `""`, `[]`, `{}`, `None` and `False` are false; most other values are true. Only the first matching branch runs.
- A `for` loop runs its body once per item in an iterable. A `while` loop repeats while its condition stays true.
- `break` leaves the loop; `continue` skips to the next item.
- In Spark, a column-level `if` becomes `F.when(...).otherwise(...)`. Python loops stay on the driver, for example to walk column names.

## Code

Assign a grade to each score.

```python
scores = [72, 95, 58, 81]
for score in scores:
    if score >= 90:
        grade = "A"
    elif score >= 70:
        grade = "B"
    else:
        grade = "C"
    print(score, grade)
```

| Line | What it does |
| --- | --- |
| 1 | Creates the list of scores. |
| 2 | Starts a loop that visits each score. |
| 3 | Checks the first condition: 90 or more. |
| 4 | Assigns an A when it matches. |
| 5 | Checks the next condition only if the first failed. |
| 6 | Assigns a B for 70 or more. |
| 7 | Runs when neither earlier condition matched. |
| 8 | Assigns a C. |
| 9 | Prints the score and its grade. |

Expected output:

```output
72 B
95 A
58 C
81 B
```

## Common mistakes

- **Using `=` instead of `==`** in a condition.
- **Off-by-one ranges**: `range(3)` gives `0, 1, 2`, not `1, 2, 3`.
- **Wrong branch order**: check the most specific condition first. A `>= 70` check before `>= 90` would make 95 a B.
- **Looping over a DataFrame row by row**: it is slow and uses driver memory. Use column functions instead.

## Practice

```quiz
{
  "question": "What does break do inside a loop?",
  "options": ["Skips the rest of the current item", "Leaves the loop immediately", "Restarts the loop", "Raises an exception"],
  "answer": 1,
  "explanation": "break ends the whole loop. continue skips only the rest of the current iteration."
}
```

```exercise
{
  "title": "Sum the even numbers",
  "prompt": "Use a loop to add only the even numbers from 1 to 10 and print the total.",
  "starter": "total = 0\nfor n in range(1, 11):\n    # add even numbers here\n    pass\nprint(total)",
  "solution": "total = 0\nfor n in range(1, 11):\n    if n % 2 == 0:\n        total += n\nprint(total)",
  "explanation": "n % 2 == 0 is true for even numbers, so only those are added. The result is 30."
}
```

## Summary

`if`/`elif`/`else` choose one branch, and `for`/`while` repeat work. In PySpark, column conditions use `when`/`otherwise`, while Python loops stay on the driver.

See also [when and otherwise](../05-dataframe-operations/when-otherwise.html) — for the column-level equivalent of branching logic in Spark.
