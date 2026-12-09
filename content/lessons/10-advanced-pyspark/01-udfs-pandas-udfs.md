---
title: UDFs and Pandas UDFs
summary: Run your own Python functions on Spark columns, row by row or vectorized with pandas.
minutes: 16
level: Advanced
tags: [spark, advanced, udf, pandas-udf, arrow, python]
---

## What is it?

A **UDF** (user-defined function) wraps a Python function so it can be used on a
DataFrame column. A **pandas UDF** is a vectorized UDF: it receives a pandas Series per
batch instead of one row at a time. A **PyArrow UDF** (`F.arrow_udf`) receives a
`pyarrow.Array` per batch instead, with no pandas conversion at all.

> **Warning — always declare the return type.** Legacy tutorials call
> `udf(my_func)` with no return type. Spark then silently defaults the return
> type to `StringType()`: a function returning `42` produces the string `'42'`,
> so sums, joins and comparisons quietly break. Always pass a type, for
> example `F.udf(my_func, "int")`.

```python
from pyspark.sql.functions import udf, pandas_udf

clean = udf(lambda s: s.strip().lower(), "string")
df.withColumn("email", clean("email"))

@pandas_udf("double")
def zscore(s: pd.Series) -> pd.Series:
    return (s - s.mean()) / s.std()
```

## Why do we need it?

Spark has hundreds of built-in functions, but sometimes you need custom logic: a
proprietary scoring formula, a specialized parser, or a library that only exists in
Python.

UDFs let you express that logic. Pandas UDFs make it practical for medium-sized data by
processing batches with vectorized operations.

## A simple real-world example

A CRM stores phone numbers in many shapes: `"+1 (555) 010-2000"`, `"555.010.2000"`,
`"5550102000"`. You want the last 10 digits. There is no single built-in for this, so a
small Python function does it.

For a numeric score, you also want a z-score per batch. A pandas UDF computes it with
vectorized pandas code instead of one Python call per row.

## How it works

```diagram
{"name": "partitions", "caption": "A UDF runs inside each partition's Python worker; a pandas UDF processes Arrow batches instead of single rows.", "alt": "Partitions feeding Python worker processes that execute the user function and return results."}
```

- Spark launches a Python worker process for each task. The JVM executor must spin up a
  Python interpreter worker, then serialize **every row** across the JVM–Python boundary
  and back again.
- A row UDF pays that round trip once **per row**, so Python call overhead dominates.
  This is why row-by-row UDFs are slow, even when the function itself is trivial.
  Spark 4.3 improves the transfer itself with pipelined JVM–Python UDF data transfer
  (`SPARK-56642`), but built-ins still win.
- A pandas UDF uses Apache Arrow to transfer a whole batch as columnar data, then runs a
  vectorized pandas operation.
- **`F.arrow_udf`** skips pandas entirely: your function gets a `pyarrow.Array` and uses
  `pyarrow.compute` kernels, avoiding both per-row calls and pandas conversion overhead.
- A **Python UDTF** (`@F.udtf`) is different again: its `eval` method yields whole rows,
  so one call can return a table with many rows and columns.
- Spark 4.3 also has an **experimental transpiler**
  (`spark.sql.experimental.optimizer.transpilePyUDFs=true`, with ANSI mode on): simple
  scalar Python UDFs — a named lambda or annotated function on its own line — can be
  compiled into native Catalyst expressions. Coverage is narrow; anything unsupported
  falls back to interpreted Python.
- Catalyst treats UDFs as a black box: no pushdown, no codegen inside the function.
- `spark.sql.execution.arrow.maxRecordsPerBatch` (default 10,000) controls batch size.

## PySpark syntax

```python
from pyspark.sql import functions as F
from pyspark.sql.types import StringType, DoubleType

# row UDF
my_udf = F.udf(lambda x: x.upper() if x else None, StringType())

# decorator form
@F.udf("string")
def first_letter(name):
    return name[0] if name else None

# pandas UDF
import pandas as pd
from pyspark.sql.functions import pandas_udf

@pandas_udf(DoubleType())
def normalize(s: pd.Series) -> pd.Series:
    return (s - s.mean()) / s.std()

# PyArrow UDF (Spark 4.x): pyarrow.Array in, pyarrow.Array out, no pandas
import pyarrow as pa
import pyarrow.compute as pc

@F.arrow_udf(StringType())
def upper_arrow(s: pa.Array) -> pa.Array:
    return pc.utf8_upper(s)

# Python UDTF: eval yields rows; one call returns a table (many rows/columns)
@F.udtf(returnType="c1: int, c2: int")
class PlusOne:
    def eval(self, x: int):
        yield x, x + 1

# call it as PlusOne(F.lit(1)), or register it: spark.udtf.register("plus_one", PlusOne),
# then query it from SQL: SELECT * FROM plus_one(1)

# Spark 4.3 experimental transpilation of simple scalar UDFs to Catalyst
spark.conf.set("spark.sql.experimental.optimizer.transpilePyUDFs", "true")
```

## Commonly used code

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

## Line-by-line explanation

Lines refer to the "Commonly used code" block above.

| Line | What it does |
| --- | --- |
| 1–3 | Imports pandas, the `F` function namespace and `StringType`. |
| 5–8 | Builds a three-row DataFrame with raw phones and amounts. |
| 10–14 | Defines `last_ten_digits`: keeps digit characters, returns the last ten, `None` stays `None`. |
| 16 | Wraps the Python function and declares its Spark return type — never omit it. |
| 17 | Applies the row UDF to `phone_raw` and adds the result as `phone`. |
| 19–21 | Declares a pandas UDF that receives a Series per batch and returns a `double`. |
| 23–24 | Repartitions to one partition so the whole dataset is one batch, then adds the z-score column. |
| 25 | Runs the job and prints the result. |

## Sample input

```text
phone_raw          | amount
+1 (555) 010-2000  | 10.0
555.010.2001       | 20.0
5550102002         | 30.0
```

## Expected output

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

- **Missing return type**: `F.udf(my_func)` with no type silently defaults to
  `StringType()` — numbers come back as strings (`42` becomes `'42'`). A wrong type
  yields nulls or wrong values. Always declare it.
- **Expecting transpilation to save a complex UDF**: Spark 4.3
  `transpilePyUDFs` is experimental and only lowers simple scalar functions
  (named lambda or annotated function, one per line); the rest stays interpreted Python.
- **Returning `None` from a non-nullable type**: declare the type nullable.
- **Importing heavy libraries inside the function**: the cost repeats per row.
- **Using a pandas UDF without pyarrow**: install `pyarrow` on every node.
- **Mixing pandas and Spark semantics**: a pandas UDF receives only the selected Series.
- **Forgetting that a pandas UDF runs per batch**: a batch-level mean or z-score depends
  on how rows are partitioned. Repartition first when the whole dataset must be one batch.
- **Assuming UDFs are optimized**: filters inside a UDF cannot be pushed down.
- **Using a UDF where a built-in exists**: slower and harder to optimize.

## Performance tips

- Try built-in functions first: `regexp_replace`, `trim`, `lower`, `to_date`, `when`.
- Prefer pandas UDFs over row UDFs for numeric or string vector work.
- Prefer `F.arrow_udf` with `pyarrow.compute` when pandas conversion is pure overhead.
- Transpilation (`transpilePyUDFs`) is a safety net for trivial scalar UDFs, not a
  reason to keep a UDF that a built-in already replaces.
- Keep the number of UDF columns small; each one crosses the JVM/Python boundary.
- Filter and select before applying the UDF.
- Tune `maxRecordsPerBatch` for memory versus overhead.
- Cache the result if it is reused and expensive.

## Interview questions

1. Why is a Python UDF slower than a built-in function? The JVM executor must spin up a
   Python interpreter worker and serialize every row across the boundary and back; a
   built-in runs in the JVM as a Catalyst expression.
2. How does a pandas UDF differ from a row UDF? It receives a whole Arrow batch as a
   pandas Series and runs vectorized code, instead of one Python call per row.
3. What role does Arrow play? It transfers columnar batches between JVM and Python
   cheaply; `F.arrow_udf` goes further and stays in `pyarrow.Array` instead of pandas.
4. Why can't Catalyst push a filter through a UDF? The UDF is opaque: the optimizer
   cannot see inside it, so nothing crosses it.
5. When is a UDF the right tool? When no built-in does the job and the logic genuinely
   needs Python — and then prefer `arrow_udf`/pandas UDFs, with a declared return type.
6. What goes wrong with `udf(my_func)` and no return type? It defaults to `StringType()`,
   so numbers silently come back as strings.
7. Row UDF vs pandas UDF vs `arrow_udf` vs UDTF? Row: one value per row. Pandas/Arrow:
   one vectorized batch in and out. UDTF (`@F.udtf`): `eval` yields many rows, so one
   call returns a table.

## Practice exercises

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

UDFs let you run custom Python on Spark columns. Row UDFs are simple but slow: every row
crosses the JVM–Python boundary into a spawned Python worker. Pandas UDFs and Spark 4.x
`F.arrow_udf` batch data with Arrow and are much faster for vectorized work, and Python
UDTFs (`@F.udtf`) return whole tables. Use built-ins first, always declare the return
type, and keep UDF columns few. Runnable version: [Write a zero-pandas Arrow UDF with pyarrow.compute](../../cookbook.html#n-010) in the PySpark Cookbook shows the `arrow_udf` pattern end to end.
