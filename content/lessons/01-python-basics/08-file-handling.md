---
title: File Handling
summary: Read and write text files safely with open(), with blocks, encodings and the json module.
minutes: 13
level: Beginner
tags: [python, files, io, json]
---

## What is it?

**File handling** means opening a file, reading or writing its contents, and closing it. Python does this with the built-in `open()` function.

## Example

A small script writes a report to `report.txt`, then reads it back to check the result.

## How it works

- `open(path, mode, encoding=...)` returns a file object. Modes are `"r"` for read (the default), `"w"` for write (creates or truncates), `"a"` for append, `"x"` for create only, and `"rb"` / `"wb"` for binary.
- The `with` statement is a **context manager**. It closes the file when the block ends, even if an exception happens.
- Iterate over the file object to read large files one line at a time instead of calling `.read()`.
- In Spark, file handling becomes reader and writer options such as `spark.read.csv(...)` and `df.write.mode("overwrite").parquet(...)`. Write modes are `overwrite`, `append`, `ignore` and `error`.

## Code

```python
with open("notes.txt", "w", encoding="utf-8") as f:
    f.write("first line\n")
    f.write("second line\n")

with open("notes.txt", encoding="utf-8") as f:
    for line in f:
        print(line.strip())
```

| Line | What it does |
| --- | --- |
| 1 | Opens the file for writing, with UTF-8 encoding, inside a context manager. |
| 2 | Writes the first line plus a newline. |
| 3 | Writes the second line plus a newline. |
| 5 | Reopens the same file for reading. |
| 6 | Iterates over the file one line at a time. |
| 7 | Removes the trailing newline and prints the line. |

Expected output:

```output
first line
second line
```

## Common mistakes

- **Not closing files**: without `with`, data may not be flushed to disk.
- **Using `"w"` by accident**: it erases an existing file. Use `"a"` to append.
- **Wrong encoding**: reading a UTF-8 file as another encoding produces broken characters.
- **Assuming a path exists**: `open("missing.txt")` raises `FileNotFoundError`.

## Practice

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

Open files with `with open(...)`, choose the right mode, and set an encoding. Iterate large files line by line; in Spark, the same ideas become read and write options on directories.

See also [Read a CSV file with header and inferred schema](../../cookbook.html#i-001) — to move from local files to reading a CSV with Spark.
