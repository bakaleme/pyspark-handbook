---
title: File Handling
summary: Read and write text files safely with open(), with blocks, encodings and the json module.
minutes: 13
level: Beginner
tags: [python, files, io, json]
---

## What is it?

**File handling** means opening a file, reading or writing its contents, and closing it.
Python does this with the built-in `open()` function.

```python
with open("data.txt", encoding="utf-8") as f:
    text = f.read()
```

## Why do we need it?

Data does not appear inside your program. It lives in files: CSV exports, JSON logs,
configuration, Parquet. Even in Spark, you first read files and finally write files. Knowing
how to open, read, write and close them correctly (and what can go wrong) makes you a better
debugger when a Spark read fails.

## A simple real-world example

A small script writes a report, then reads it back to check the result:

```python
with open("report.txt", "w", encoding="utf-8") as f:
    f.write("orders: 3\nrevenue: 245.5\n")

with open("report.txt", encoding="utf-8") as f:
    print(f.read())
```

## How it works

`open(path, mode, encoding=...)` returns a file object.

| Mode | Meaning |
| --- | --- |
| `"r"` | read (default); fails if the file is missing |
| `"w"` | write; creates or truncates the file |
| `"a"` | append |
| `"x"` | create; fails if it already exists |
| `"rb"` / `"wb"` | binary read / write |

The `with` statement is a **context manager**. It closes the file when the block ends, even
if an exception happens.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">open()</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">read / write</span><span class="flow-arrow">→</span><span class="flow-box">close</span></div>
  <div class="flow-row"><span class="flow-box">with block starts</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">file is open</span><span class="flow-arrow">→ block ends →</span><span class="flow-box">file closes automatically</span></div>
  <figcaption>The with block guarantees the close, even when the code inside raises an error.</figcaption>
</figure>

## PySpark syntax

Spark reads and writes whole directories of files. File handling becomes reader and writer
options:

```python
df = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
df.write.mode("overwrite").parquet("out/orders")
```

Common write modes are `overwrite`, `append`, `ignore` and `error` (the default).

## Commonly used code

```python
with open("notes.txt", "w", encoding="utf-8") as f:
    f.write("first line\n")
    f.write("second line\n")

with open("notes.txt", encoding="utf-8") as f:
    for line in f:
        print(line.strip())
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Opens the file for writing, with UTF-8 encoding, inside a context manager. |
| 2 | Writes the first line plus a newline. |
| 3 | Writes the second line plus a newline. |
| 4 | Blank line; the `with` block ends and the file closes. |
| 5 | Reopens the same file for reading. |
| 6 | Iterates over the file one line at a time. |
| 7 | Removes the trailing newline and prints the line. |

## Sample input

```text
two lines of text written by the first block
```

## Expected output

```output
first line
second line
```

## Common mistakes

- **Not closing files**: without `with`, data may not be flushed to disk.
- **Using `"w"` by accident**: it erases an existing file. Use `"a"` to append.
- **Wrong encoding**: reading a UTF-8 file as another encoding produces broken characters.
- **Assuming a path exists**: `open("missing.txt")` raises `FileNotFoundError`.
- **Reading a huge file with `.read()`**: it loads everything into memory. Iterate lines
  instead.
- **Writing a directory in Python**: `open()` writes one file; Spark writes a directory of
  part files.

## Performance tips

- Iterate over a file object instead of calling `.readlines()` on large files.
- Use `encoding="utf-8"` explicitly for portable behaviour.
- For binary formats such as Parquet, let Spark handle the file format.
- Avoid opening and closing a file inside a loop; open once and write many records.
- In Spark, prefer one big file per partition over thousands of tiny files.

## Interview questions

1. Why is `with open(...)` preferred over a manual `close()`?
2. What is the difference between `"w"` and `"a"`?
3. How do you read a large file without loading it all into memory?
4. What happens if you open a missing file in read mode?
5. How does `spark.read.csv` relate to Python file handling?

## Practice exercises

```quiz
{
  "question": "Why is the with statement used when opening files?",
  "options": ["It makes reading faster", "It closes the file automatically", "It converts the file to JSON", "It prevents all errors"],
  "answer": 1,
  "explanation": "with is a context manager: it closes the file when the block ends, even if an exception occurs."
}
```

```exercise
{
  "title": "Count non-empty lines",
  "prompt": "Write three lines to a file, then read it back and count lines that are not empty.",
  "starter": "with open(\"lines.txt\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"alpha\\n\\nbeta\\n\")\n\n# reopen and count non-empty lines\ncount = 0",
  "solution": "with open(\"lines.txt\", \"w\", encoding=\"utf-8\") as f:\n    f.write(\"alpha\\n\\nbeta\\n\")\n\ncount = 0\nwith open(\"lines.txt\", encoding=\"utf-8\") as f:\n    for line in f:\n        if line.strip():\n            count += 1\nprint(count)",
  "explanation": "line.strip() is empty for a blank line, so only alpha and beta are counted. The answer is 2."
}
```

## Summary

Open files with `with open(...)`, choose the right mode, and specify an encoding. Iterate
large files line by line instead of reading everything. In Spark the same ideas become read
and write options, with directories instead of single files.

See also [Read a CSV file with header and inferred schema](../../cookbook.html#i-001) — to move from local files to reading a CSV with Spark.
