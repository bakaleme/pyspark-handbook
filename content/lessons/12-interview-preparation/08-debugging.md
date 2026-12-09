---
title: Debugging Interview Questions
summary: Read Spark errors, separate driver from executor failures, and fix them methodically.
minutes: 26
level: Interview
tags: [interview, debugging, operations]
---

## What is it?

Debugging questions present a failure and ask how you would investigate:

- `OutOfMemoryError` on the driver or an executor
- `AnalysisException: cannot resolve column`
- `Task not serializable`
- a stage that keeps retrying
- wrong numbers with no error at all
- a job that works locally and fails on the cluster

## Why do we need it?

Production support is part of the job. Interviewers want to see whether you can read a stack
trace, find the real cause, and avoid random config changes. Debugging also tests data
thinking: many "Spark bugs" are duplicate keys, nulls or bad casts.

## A simple real-world example

A nightly job fails with a long Java stack trace. The last line says only "Job aborted".
Reading upward, a `Caused by` line shows `ArithmeticException: Division by zero` inside a
task, and the stage id points to a join followed by a ratio calculation. The fix is to guard
the denominator with `F.when(...).otherwise(None)`, not to increase executor memory.

## How it works

Follow the chain from the outside in:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Application</span><span class="flow-arrow">→</span><span class="flow-box">Job</span><span class="flow-arrow">→</span><span class="flow-box">Stage</span><span class="flow-arrow">→</span><span class="flow-box">Task</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Exception</span></div>
  <figcaption>Find the innermost "Caused by", then map the stage back to your code.</figcaption>
</figure>

Three questions narrow almost every failure:

1. **Where?** Driver (your Python code, `collect`, broadcast) or executor (a task)?
2. **What?** Code error (`AnalysisException`), resource error (OOM, disk), or data error
   (cast, null, divide by zero)?
3. **When?** First run, a specific date, a specific file, or after a code change?

## PySpark syntax

```python
from pyspark.sql import functions as F
from pyspark.sql.utils import AnalysisException

spark.sparkContext.setLogLevel("WARN")
df.printSchema()
df.where(F.col("customer_id").isNull()).count()
df.explain("formatted")

try:
    df = spark.read.parquet("data/orders")
except AnalysisException as error:
    print("Could not read orders:", error)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports column functions. |
| 3–6 | Creates raw string data with a null key, an invalid amount and a duplicate id. |
| 8 | Parses the amount safely: invalid values become null instead of failing. |
| 10 | Counts rows to confirm nothing was lost. |
| 11 | Finds rows with a missing join key. |
| 12 | Finds rows whose amount could not be parsed. |
| 13 | Counts keys that appear more than once. |
| 15 | Displays the parsed data for inspection. |

## Sample input

```text
+--------+-----------+------+
|order_id|customer_id|amount|
+--------+-----------+------+
|       1|        C-1|  10.5|
|       2|       NULL|  20.0|
|       2|        C-2|  oops|
+--------+-----------+------+
```

## Expected output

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

- **Reading only the last line of the trace.** The first `Caused by` is usually the cause.
- **Changing memory settings before finding the cause.** OOM can be skew, not size.
- **Ignoring the stage id.** The stage tells you which transformation is failing.
- **Catching every exception.** You lose the trace you need.
- **Assuming data is clean.** Check nulls, duplicates and invalid values first.
- **Forgetting ANSI mode.** In Spark 4, invalid casts can raise instead of returning null;
  use `try_cast` when cleaning.
- **Logging sensitive values.** Never log full rows with personal data.
- **Testing only on tiny data.** Skew and memory problems appear at scale.

## Performance tips

- Set the log level to `WARN` to reduce noise.
- Use `explain("formatted")` before and after a fix.
- Sample the failing partition instead of rerunning the full job.
- Persist a cleaned intermediate result while debugging.
- Check the Spark UI's failed tasks and their stderr links.
- Add small assertions (`count`, `distinct` keys) around each stage.

## Interview questions

**1. A job fails with a long Java stack trace. How do you start?**

Find the first `Caused by` at the bottom of the chain, identify whether it happened in the driver or a task, note the stage id, and map that stage to your transformations. Then reproduce on a small sample.

**2. Driver OOM vs executor OOM?**

Driver OOM usually comes from `collect`, `toPandas`, large broadcasts or too many Python objects. Executor OOM comes from task data: skew, huge partitions, caching, wide rows. The fix differs: shrink the result for the driver, reshape partitions for executors.

**3. `AnalysisException: cannot resolve 'name'` — causes?**

A typo, wrong case, a column that was dropped or renamed earlier, a missing import of functions, or a column that only exists after a join alias. Print the schema at that point.

**4. `Path does not exist` when reading?**

The path is wrong for the cluster's filesystem, the file was not produced yet, or permissions hide it. Check the exact path, the default filesystem, and whether an earlier step failed silently.

**5. What causes `Task not serializable`?**

The closure Spark must send to executors captures something non-serializable, commonly a `SparkSession`, a DataFrame inside a UDF, a database connection, or a lock. Use only serializable values inside `map`/`foreach`/UDFs, or open resources per partition.

**6. A stage retries four times and fails. What do you check?**

Executor stderr: OOM, disk full, a Python exception, or a lost node. Also check whether the same task id fails: a deterministic data bug repeats, a flaky infrastructure error moves.

**7. A UDF throws `NullPointerException`.**

The UDF receives null and calls a method on it. Guard with `if x is None: return None`, or let Spark skip nulls with a `when` expression.

**8. Why does a cast fail with `CAST_INVALID_INPUT`?**

ANSI mode is on, so an invalid string cast raises instead of returning null. Clean the data, use `try_cast`, or check the regex before casting. Do not disable ANSI globally just to hide bad data.

**9. The job succeeds but the numbers are wrong. How do you debug?**

Compare counts and totals at every stage, check key uniqueness before joins, check null keys, verify filters, and diff the output against a trusted small sample or the previous day's result.

**10. Works locally, fails on the cluster. Why?**

Different data volume (skew, OOM), different Python/Java versions, missing files or packages on executors, different default configs, or permissions. Check the environment first, then scale.

**11. How do you debug a Python UDF?**

Reproduce the function on a few collected rows locally, add defensive returns for null, test the vectorized version, and inspect executor logs for the Python traceback.

**12. What is speculative execution?**

Spark can launch a duplicate attempt for a slow task and keep the first to finish. It helps with stragglers but wastes resources if the task is genuinely skewed. Check whether speculation is masking a deeper problem.

## Practice exercises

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

Debug in layers: application, job, stage, task, exception. Decide whether the problem is code, resources or data, then prove it on a small sample. Never change configs before you can name the cause.

See also [Monitoring and Debugging](../11-production-data-engineering/monitoring-debugging.html) — for a structured way to debug failing jobs.
