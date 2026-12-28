---
title: Iterators and Generators
summary: Produce values one at a time with next(), yield and generator expressions to keep memory flat.
minutes: 14
level: Beginner
tags: [python, iterators, generators, memory]
---

## What is it?

An **iterator** gives you one item at a time and raises `StopIteration` when it runs out. A **generator** is a function that creates an iterator using `yield`.

## Example

A log file has millions of lines. Read one line at a time, parse it, and move on instead of loading the whole file into memory.

## How it works

- Anything you can loop over is **iterable**. `iter(x)` returns an **iterator**; `next(it)` returns the next item or raises `StopIteration`.
- A generator function uses `yield`. Each `yield` pauses the function and hands one value out; the next `next()` resumes right after it.
- Generator expressions use parentheses: `(n * n for n in range(5))`.
- In Spark, each task receives an iterator of rows. `mapPartitions` can yield transformed rows from that iterator, and `df.toLocalIterator()` streams partitions to the driver one at a time.

## Code

```python
def read_batches(lines, size=2):
    batch = []
    for line in lines:
        batch.append(line)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch

for batch in read_batches(["a", "b", "c"]):
    print(batch)
```

| Line | What it does |
| --- | --- |
| 1 | Defines a generator function with a default batch size. |
| 2 | Starts an empty batch. |
| 3 | Walks the input lines. |
| 4 | Adds one line to the current batch. |
| 5 | Checks whether the batch is full. |
| 6 | Yields the full batch and pauses here. |
| 7 | Starts a fresh batch after resuming. |
| 8 | After the loop, checks for a final partial batch. |
| 9 | Yields the leftover batch, if any. |
| 11 | Calls the generator and loops over the batches it produces. |
| 12 | Prints each batch. |

Expected output:

```output
['a', 'b']
['c']
```

## Common mistakes

- **Reusing an exhausted iterator**: after it is consumed, it is empty. Create a new one or convert it to a list.
- **Indexing a generator**: `gen[0]` fails; use `next(gen)` or `list(gen)`.
- **Returning instead of yielding**: `return` ends the function and gives a single value.
- **Calling `collect()` on a huge Spark DataFrame**: it materializes everything on the driver. Stream with `toLocalIterator()` instead.

## Practice

```quiz
{
  "question": "What does yield do inside a function?",
  "options": ["Ends the function permanently", "Returns one value and pauses the function", "Creates a list", "Raises StopIteration"],
  "answer": 1,
  "explanation": "yield produces one value and pauses. The next call resumes after it. The function becomes a generator."
}
```

```exercise
{
  "title": "Positive numbers generator",
  "prompt": "Write a generator positives(numbers) that yields only values greater than zero, then print the result for [-2, 0, 3, 5].",
  "starter": "def positives(numbers):\n    # yield positive values\n    pass\n\nprint(list(positives([-2, 0, 3, 5])))",
  "solution": "def positives(numbers):\n    for n in numbers:\n        if n > 0:\n            yield n\n\nprint(list(positives([-2, 0, 3, 5])))",
  "explanation": "The generator yields 3 and 5 and skips the rest. list() consumes it into [3, 5]."
}
```

## Summary

Iterators produce items one at a time, and generators create them with `yield`. They keep memory flat and fit Spark's partition-by-partition model, but an iterator can only be consumed once.

See also [mapPartitions basics](../../cookbook.html#l-007) — to see partition iterators processed one element at a time.
