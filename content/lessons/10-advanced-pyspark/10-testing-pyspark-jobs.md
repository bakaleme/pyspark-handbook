---
title: Testing PySpark Jobs
summary: Build a fast local test setup, test transformations as pure functions, and assert on real DataFrames.
minutes: 16
level: Advanced
tags: [spark, advanced, testing, pytest, unit-tests, data-quality]
---

## What is it?

Testing a PySpark job means running its transformations on small, known DataFrames and
checking the output: rows, schema and edge cases.

```python
result = transform(input_df)
assert result.count() == 2
```

Most logic can be tested without a cluster, a data lake or production data.

## Why do we need it?

Data pipelines fail silently. A join that duplicates rows, a deduplication that keeps
the wrong record, or a null that becomes zero can run for weeks before someone notices.

Tests catch these regressions, document expected behavior and make refactoring safe.

## A simple real-world example

A team has a function that keeps the latest record per customer. A new Spark version
changes the tie-breaking of a window function. A unit test with two records for the same
customer and the same timestamp fails immediately, before the pipeline ships.

## How it works

```text
            ┌──────────────────────────┐
            │   integration tests      │  real files, few
            ├──────────────────────────┤
            │   pipeline tests         │  read → transform → write
            ├──────────────────────────┤
            │   transformation tests   │  most tests, fast
            └──────────────────────────┘
```

- Create one local `SparkSession` for the whole test session.
- Build small DataFrames with `spark.createDataFrame`.
- Call a pure function that takes a DataFrame and returns a DataFrame.
- Assert on sorted collected rows, schemas and counts.
- Use `tmp_path` for file I/O tests.
- Compare DataFrames with a helper or a library such as `chispa`.

## PySpark syntax

```python
import pytest
from pyspark.sql import SparkSession

@pytest.fixture(scope="session")
def spark():
    session = (
        SparkSession.builder
            .master("local[2]")
            .appName("tests")
            .config("spark.sql.shuffle.partitions", "2")
            .config("spark.ui.enabled", "false")
            .getOrCreate()
    )
    yield session
    session.stop()
```

## Commonly used code

```python
import pytest
from pyspark.sql import SparkSession, functions as F
from pyspark.sql.window import Window

@pytest.fixture(scope="session")
def spark():
    session = (
        SparkSession.builder
            .master("local[2]")
            .appName("unit-tests")
            .config("spark.sql.shuffle.partitions", "2")
            .config("spark.ui.enabled", "false")
            .getOrCreate()
    )
    yield session
    session.stop()

def latest_per_customer(df):
    w = Window.partitionBy("customer_id").orderBy(F.col("updated_at").cast("timestamp").desc())
    return (df.withColumn("rn", F.row_number().over(w))
              .filter(F.col("rn") == 1)
              .drop("rn"))

def test_keeps_latest_record(spark):
    df = spark.createDataFrame(
        [(1, "old", "2024-01-01 10:00:00"),
         (1, "new", "2024-01-02 10:00:00"),
         (2, "only", "2024-01-01 10:00:00")],
        ["customer_id", "name", "updated_at"],
    )
    result = {r.customer_id: r.name for r in latest_per_customer(df).collect()}
    assert result == {1: "new", 2: "only"}

def test_output_columns(spark):
    df = spark.createDataFrame([(1, "a", "2024-01-01 10:00:00")],
                               ["customer_id", "name", "updated_at"])
    assert latest_per_customer(df).columns == ["customer_id", "name", "updated_at"]
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 5–6 | Declares a session-scoped fixture shared by every test. |
| 7–14 | Starts a local session with two cores, tiny shuffle partitions, and the UI off. |
| 15 | Hands the session to the test. |
| 16 | Stops it once all tests finish. |

## Sample input

```text
customer_id | name | updated_at
1           | old  | 2024-01-01 10:00:00
1           | new  | 2024-01-02 10:00:00
2           | only | 2024-01-01 10:00:00
```

## Expected output

```output
$ uv run pytest -q
..                                                                       [100%]
2 passed in 3.42s
```

## Common mistakes

- **Starting a SparkSession per test**: the suite becomes very slow.
- **Asserting on `collect()` order**: partitions have no guaranteed order. Sort first.
- **Testing only the happy path**: include nulls, duplicates and empty input.
- **Comparing doubles exactly**: use `pytest.approx` or round.
- **Testing against production data**: slow, flaky and not reproducible.
- **Not testing the schema**: a silent type change breaks downstream jobs.
- **Leaking temp directories or sessions**: later tests interfere.

## Performance tips

- Use a session-scoped fixture and `local[2]`.
- Run with `uv run pytest` on Python 3.11–3.14 (3.10 dropped in PySpark 4.3.0). For small local tests, opt in to `spark.sql.optimizer.singleTaskExecution.enabled=true` (Project Feather) to speed up tiny queries.
- Set `spark.sql.shuffle.partitions=2` and disable the UI.
- Keep test DataFrames tiny.
- Test pure transformations separately from file I/O.
- Mark slow integration tests and run them less often.

## Interview questions

1. How do you create a SparkSession for tests?
2. Why should transformations be pure functions?
3. How do you compare two DataFrames in a test?
4. Why is asserting on collect order a bad idea?
5. What belongs in a unit test versus an integration test?

## Practice exercises

```quiz
{
  "question": "Why use scope='session' for the SparkSession fixture?",
  "options": ["It makes tests parallel", "It starts Spark once instead of per test", "It enables the UI", "It caches DataFrames"],
  "answer": 1,
  "explanation": "Starting and stopping Spark is expensive, so one session is shared across the whole test run."
}
```

```exercise
{
  "title": "Test a dedupe function",
  "prompt": "Write a test that checks latest_per_customer keeps one row per customer, the newest one.",
  "starter": "def test_latest(spark):\n    df = spark.createDataFrame(...)\n    result = latest_per_customer(df)\n    assert ...",
  "solution": "def test_latest(spark):\n    df = spark.createDataFrame(\n        [(1, \"old\", \"2024-01-01 10:00:00\"), (1, \"new\", \"2024-01-02 10:00:00\")],\n        [\"customer_id\", \"name\", \"updated_at\"],\n    )\n    result = {r.customer_id: r.name for r in latest_per_customer(df).collect()}\n    assert result == {1: \"new\"}",
  "explanation": "The test covers the key behavior: one row per customer, and the newest record wins."
}
```

## Summary

Test transformations as pure functions on tiny DataFrames with one shared local session.
Assert on rows, schemas and edge cases, keep file I/O in separate integration tests, and
make the suite fast enough to run on every change.

See also [Unit testing transformations with pytest](../../cookbook.html#l-008) — to unit test transformations with pytest.
