---
title: UDFs and Pandas UDFs
summary: Run your own Python functions on Spark columns, row by row or vectorized with pandas.
minutes: 16
level: Advanced
tags: [spark, advanced, udf, pandas-udf, arrow, python]
---

## What is it?

A **UDF** (user-defined function) wraps a Python function so it runs on a DataFrame column. A **pandas UDF** receives a pandas Series per batch; a **PyArrow UDF** (`F.arrow_udf`) receives a `pyarrow.Array` per batch with no pandas conversion.

## Example

A CRM stores phone numbers in many shapes, such as `"+1 (555) 010-2000"`, `"555.010.2000"` and `"5550102000"`. A Python function extracts the last 10 digits, and a pandas UDF computes a z-score per batch.

## How it works

```diagram
{"name": "partitions", "caption": "A UDF runs inside each partition's Python worker; a pandas UDF processes Arrow batches instead of single rows.", "alt": "Partitions feeding Python worker processes that execute the user function and return results."}
```

- Spark launches a Python worker for each task and serializes every row across the JVM-Python boundary and back. A row UDF pays that cost once per row.
- A pandas UDF uses Apache Arrow to transfer a whole batch as columnar data, then runs a vectorized pandas operation.
- `F.arrow_udf` skips pandas entirely: your function gets a `pyarrow.Array` and uses `pyarrow.compute` kernels.
- A **Python UDTF** (`@F.udtf`) yields whole rows from `eval`, so one call can return a table with many rows and columns.
- Catalyst treats UDFs as a black box: no pushdown, no codegen inside the function.
- Spark 4.3 adds pipelined JVM-Python transfer (`SPARK-56642`) and experimental transpilation of simple scalar UDFs (`spark.sql.experimental.optimizer.transpilePyUDFs=true`, ANSI mode on).

## Code

The input is three rows with raw phone numbers and amounts.

```python
import pandas as pd
from pyspark.sql import functions as F
from pyspark.sql.types import StringType

df = spark.createDataFrame(
    [("+1 (555) 010-2000", 10.0), ("555.010.2001", 20.0), ("5550102002", 30.0)],
    ["phone_raw", "amount"],
)

def last_ten_digits(value):
    if value is None:
        return None
    digits = "".join(ch for ch in value if ch.isdigit())
    return digits[-10:]

phone_udf = F.udf(last_ten_digits, StringType())
cleaned = df.withColumn("phone", phone_udf("phone_raw"))

@F.pandas_udf("double")
def zscore(series: pd.Series) -> pd.Series:
    return (series - series.mean()) / series.std()

# one partition keeps all rows in one batch, so the z-score is computed together
result = cleaned.repartition(1).withColumn("amount_z", zscore("amount"))
result.show(truncate=False)
```

| Line | What it does |
| --- | --- |
| 1-3 | Imports pandas, the `F` function namespace and `StringType`. |
| 5-8 | Builds a three-row DataFrame with raw phones and amounts. |
| 10-14 | Defines `last_ten_digits`: keeps digit characters, returns the last ten, and leaves `None` as `None`. |
| 16 | Wraps the Python function and declares its Spark return type. |
| 17 | Applies the row UDF to `phone_raw` and adds the result as `phone`. |
| 19-21 | Declares a pandas UDF that receives a Series per batch and returns a `double`. |
| 23-25 | Repartitions to one partition so the whole dataset is one batch, adds the z-score column, and shows the result. |

Expected output:

```output
+-----------------+------+----------+---------+
|phone_raw        |amount|phone     |amount_z |
+-----------------+------+----------+---------+
|+1 (555) 010-2000|10.0  |5550102000|-1.0     |
|555.010.2001     |20.0  |5550102001|0.0      |
|5550102002       |30.0  |5550102002|1.0      |
+-----------------+------+----------+---------+
```

## Common mistakes

- **Missing return type**: `F.udf(my_func)` with no type defaults to `StringType()`, so `42` comes back as `'42'`. Always declare it.
- **Returning `None` from a non-nullable type**: declare the type nullable.
- **Using a pandas UDF without pyarrow**: install `pyarrow` on every node.
- **Forgetting that a pandas UDF runs per batch**: a batch-level z-score depends on how rows are partitioned. Repartition first when the whole dataset must be one batch.

## Practice

```quiz
{
  "question": "Why are pandas UDFs usually faster than row-by-row Python UDFs?",
  "options": ["They run in the JVM", "They process Arrow batches with vectorized operations", "They skip serialization", "They are cached automatically"],
  "answer": 1,
  "explanation": "Pandas UDFs transfer columnar batches with Arrow and run vectorized pandas code instead of one Python call per row."
}
```

```exercise
{
  "title": "Mask an email",
  "prompt": "Write a UDF that keeps the first character and the domain of an email: ada@example.com becomes a***@example.com.",
  "starter": "def mask(email): ...\nmask_udf = F.udf(..., StringType())",
  "solution": "def mask(email):\n    if not email or \"@\" not in email:\n        return None\n    local, domain = email.split(\"@\", 1)\n    return local[0] + \"***@\" + domain\n\nmask_udf = F.udf(mask, StringType())\ndf.withColumn(\"masked\", mask_udf(\"email\")).show()",
  "explanation": "The UDF handles nulls and malformed values, and the declared type matches the returned string."
}
```

## Summary

UDFs run custom Python on Spark columns. Row UDFs are slow because every row crosses the JVM-Python boundary; pandas UDFs and `F.arrow_udf` batch data with Arrow. Use built-ins first, declare the return type, and keep UDF columns few.

Runnable version: [Write a zero-pandas Arrow UDF with pyarrow.compute](../../cookbook.html#n-010).
