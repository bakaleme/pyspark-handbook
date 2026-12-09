---
title: Iterators and Generators
summary: Produce values one at a time with next(), yield and generator expressions to keep memory flat.
minutes: 14
level: Beginner
tags: [python, iterators, generators, memory]
---

## What is it?

An **iterator** is an object that gives you one item at a time. It remembers its position
and raises `StopIteration` when it is empty. A **generator** is a function that creates an
iterator using `yield`.

```python
it = iter([10, 20])
next(it)     # 10
next(it)     # 20
```

## Why do we need it?

Some data does not fit in memory. An iterator lets you process one record, one line or one
partition at a time without loading everything. Spark itself is built around this idea:
each task receives an iterator of rows. Generators also express "produce as you go"
pipelines clearly, with lazy work and low memory use.

## A simple real-world example

A log file has millions of lines. You do not want the whole file in memory. You want to read
one line, parse it, and move on:

```python
with open("app.log") as f:
    for line in f:          # f is an iterator
        level = line.split()[0]
        if level == "ERROR":
            print(line.strip())
```

## How it works

Anything you can loop over is **iterable**. `iter(x)` returns an **iterator**, and
`next(it)` returns the next item or raises `StopIteration`.

A generator function looks like a normal function but uses `yield`. Each `yield` pauses the
function and hands one value out; the next `next()` resumes right after it.

```python
def countdown(n):
    while n > 0:
        yield n
        n -= 1

list(countdown(3))   # [3, 2, 1]
```

Generator expressions use parentheses:

```python
squares = (n * n for n in range(5))
sum(squares)         # 30
```

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">call generator</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">yield 1</span><span class="flow-arrow">→</span><span class="flow-box">next()</span></div>
  <div class="flow-row"><span class="flow-box">paused</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">yield 2</span><span class="flow-arrow">→</span><span class="flow-box">next()</span></div>
  <div class="flow-row"><span class="flow-box">...</span><span class="flow-arrow">→</span><span class="flow-box">StopIteration</span></div>
  <figcaption>Each next() resumes after the last yield. Values are produced on demand, not stored in a list.</figcaption>
</figure>

## PySpark syntax

Spark hands each task an iterator of rows. `mapPartitions` is the classic place to write a
generator over that iterator:

```python
def process_partition(rows):
    for row in rows:
        yield (row.id, row.amount * 2)

df.rdd.mapPartitions(process_partition).toDF(["id", "double_amount"])
```

`df.toLocalIterator()` also streams partitions to the driver one at a time.

## Commonly used code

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

## Line-by-line explanation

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
| 10 | Blank line before the consumer. |
| 11 | Calls the generator and loops over the batches it produces. |
| 12 | Prints each batch. |

## Sample input

```text
lines = ["a", "b", "c"]
batch size = 2
```

## Expected output

```output
['a', 'b']
['c']
```

## Common mistakes

- **Trying to reuse an exhausted iterator**: after it is consumed, it is empty. Create a
  new one or convert it to a list.
- **Indexing a generator**: `gen[0]` fails; use `next(gen)` or `list(gen)`.
- **Returning instead of yielding**: `return` ends the function and gives a single value.
- **Holding references**: a generator keeps its local state until it finishes.
- **Calling `collect()` on a huge Spark DataFrame**: it materializes everything on the
  driver. Stream with `toLocalIterator()` instead.

## Performance tips

- Generators keep memory flat because values are produced on demand.
- Prefer a generator expression over a list when you only iterate once.
- In Spark, keep per-partition generators free of large driver-side lists.
- Batch small records before sending them to an external system instead of one call
  per row.

## Interview questions

1. What is the difference between an iterable and an iterator?
2. What does `yield` do to a function?
3. Why does an exhausted iterator return nothing on the second loop?
4. When would you use a generator instead of a list?
5. How does Spark use iterators inside a task?

## Practice exercises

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

Iterators produce items one at a time; generators create them with `yield`. They keep
memory low and fit Spark's partition-by-partition model. Use them for large inputs and
streaming work, and remember that an iterator can only be consumed once.

See also [mapPartitions basics](../../cookbook.html#l-007) — to see partition iterators processed one element at a time.
