---
title: Debugging Interview Questions
summary: Read Spark errors, separate driver from executor failures, and fix them methodically.
minutes: 26
level: Interview
tags: [interview, debugging, operations]
---

## What is it?

Debugging questions present a failure and ask how you would investigate: driver or executor `OutOfMemoryError`, `AnalysisException`, `Task not serializable`, a stage that keeps retrying, wrong numbers with no error, or local success but cluster failure.

## Example

A nightly job fails with a long Java stack trace ending in "Job aborted". Reading upward, a `Caused by` line shows `ArithmeticException: Division by zero` inside a task. Guard the denominator with `F.when(...).otherwise(None)`, not more memory.

## How it works

Read the trace outside in: application → job → stage → task → exception. Find the innermost `Caused by`, note driver or executor, map the stage id to your code, and reproduce on a small sample.

1. **Driver vs executor OOM.** Driver OOM comes from `collect()`, `toPandas()`, large broadcasts or many Python objects; shrink results. Executor OOM comes from skew, huge partitions, caching or wide rows; reshape partitions. Find the cause before changing memory.
2. **AnalysisException and missing paths.** `cannot resolve 'name'`: typo, case, dropped or renamed column, missing import, or alias only visible after a join; print the schema. `Path does not exist`: wrong filesystem path, file not produced yet, or permissions.
3. **Serialization, retries, UDF nulls.** `Task not serializable`: the closure captures `SparkSession`, a DataFrame, a connection or a lock; use serializable values or open resources per partition. A stage that retries then fails: check executor stderr for OOM, disk full, Python exception or lost node; data bugs repeat on the same task id, flaky errors move. UDF `NullPointerException`: guard `if x is None: return None`.
4. **ANSI casts and wrong numbers.** `CAST_INVALID_INPUT` means ANSI mode is on: clean data, use `try_cast` or a regex, and do not disable ANSI globally. Wrong numbers: compare counts and totals at every stage, check key uniqueness before joins, null keys and filters, and diff against a trusted sample.
5. **Local vs cluster; UDFs; speculation.** Works locally, fails on cluster: different data volume, versions, missing files or packages, configs or permissions; check the environment, then scale. Debug a UDF on a few collected rows and read executor logs. Speculative execution duplicates a slow task and keeps the first finisher; it helps stragglers but masks skew.

## Code

```python
from pyspark.sql import functions as F

raw = spark.createDataFrame(
    [("1", "C-1", "10.5"), ("2", None, "20.0"), ("2", "C-2", "oops")],
    ["order_id", "customer_id", "amount"],
)

parsed = raw.withColumn("amount_num", F.col("amount").try_cast("double"))

print("rows:", parsed.count())
print("null keys:", parsed.where(F.col("customer_id").isNull()).count())
print("bad amounts:", parsed.where(F.col("amount_num").isNull()).count())
print("duplicate ids:", parsed.groupBy("order_id").count().where("count > 1").count())

parsed.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports column functions. |
| 3-6 | Creates raw string data with a null key, an invalid amount and a duplicate id. |
| 8 | Parses the amount safely: invalid values become null instead of failing. |
| 10 | Counts rows to confirm nothing was lost. |
| 11 | Finds rows with a missing join key. |
| 12 | Finds rows whose amount could not be parsed. |
| 13 | Counts keys that appear more than once. |
| 15 | Displays the parsed data for inspection. |

Expected output:

```output
rows: 3
null keys: 1
bad amounts: 1
duplicate ids: 1
+--------+-----------+------+----------+
|order_id|customer_id|amount|amount_num|
+--------+-----------+------+----------+
|       1|        C-1|  10.5|      10.5|
|       2|       NULL|  20.0|      20.0|
|       2|        C-2|  oops|      NULL|
+--------+-----------+------+----------+
```

## Common mistakes

- **Reading only the last line of the trace.** Find the first `Caused by`; that is usually the cause.
- **Changing memory settings before finding the cause.** OOM can be skew, not size.
- **Catching every exception.** You lose the trace you need.
- **Assuming data is clean.** Check nulls, duplicates and invalid values first; in Spark 4 invalid casts raise, so use `try_cast`.

## Practice

```quiz
{
  "question": "You see a long Py4JJavaError. Where is the actual cause usually found?",
  "options": ["The first line", "The last line", "The first 'Caused by' entry", "In the Python version"],
  "answer": 2,
  "explanation": "The outer exception only says the job aborted. The chain of 'Caused by' entries narrows down to the real failure, usually the first one."
}
```

```exercise
{
  "title": "Quarantine bad rows",
  "prompt": "Split raw rows into good rows (amount casts to double) and bad rows (it does not), without raising an error.",
  "starter": "parsed = raw.withColumn(\"amount_num\", ...)\ngood = parsed.filter(...)\nbad = parsed.filter(...)",
  "solution": "from pyspark.sql import functions as F\nparsed = raw.withColumn(\"amount_num\", F.col(\"amount\").try_cast(\"double\"))\ngood = parsed.filter(F.col(\"amount_num\").isNotNull())\nbad = parsed.filter(F.col(\"amount_num\").isNull())\nprint(good.count(), bad.count())",
  "explanation": "try_cast returns null for invalid input instead of throwing, so bad rows can be counted and written to a quarantine table."
}
```

## Summary

Debug in layers: application, job, stage, task, exception. Decide whether the problem is code, resources or data, prove it on a small sample, and never change configs before naming the cause.

See also [Monitoring and Debugging](../11-production-data-engineering/monitoring-debugging.html) — for a structured way to debug failing jobs.
