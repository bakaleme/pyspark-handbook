---
title: Testing PySpark Jobs
summary: Build a fast local test setup, test transformations as pure functions, and assert on real DataFrames.
minutes: 16
level: Advanced
tags: [spark, advanced, testing, pytest, unit-tests, data-quality]
---

## What is it?

Testing a PySpark job means running its transformations on small, known DataFrames and checking the output: rows, schema and edge cases. Most logic can be tested without a cluster, a data lake or production data.

## Example

A team has a function that keeps the latest record per customer. A new Spark version changes the tie-breaking of a window function, and a unit test with two records for the same customer and the same timestamp fails immediately, before the pipeline ships.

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

## Code

The input is three rows for two customers.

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

| Line | What it does |
| --- | --- |
| 1-3 | Imports `pytest`, `SparkSession`, the functions module and `Window`. |
| 5-16 | Declares a session-scoped fixture that starts one local session and stops it when tests finish. |
| 18-22 | Defines `latest_per_customer`: ranks rows per customer by `updated_at` and keeps the newest. |
| 24-32 | Tests that the function keeps the newest record for each customer. |
| 34-37 | Tests that the output keeps the expected columns. |

Expected output:

```output
$ uv run pytest -q
..                                                                       [100%]
2 passed in 3.42s
```

## Common mistakes

- **Starting a SparkSession per test**: the suite becomes very slow.
- **Asserting on `collect()` order**: partitions have no guaranteed order. Sort first.
- **Testing only the happy path**: include nulls, duplicates and empty input.
- **Not testing the schema**: a silent type change breaks downstream jobs.

## Practice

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

Test transformations as pure functions on tiny DataFrames with one shared local session. Assert on rows, schemas and edge cases, keep file I/O in separate integration tests, and make the suite fast enough to run on every change.

See also [Unit testing transformations with pytest](../../cookbook.html#l-008).
