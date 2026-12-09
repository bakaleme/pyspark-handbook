export default {
  category: 'L',
  name: 'Python Integration',
  examples: [
    {
      id: 'l-001',
      title: 'A simple Python UDF',
      purpose: 'Apply a plain Python function to every row of a column.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import IntegerType`,
      code: `def add_bonus(salary):
    if salary is None:
        return None
    return int(salary * 0.1)

bonus_udf = F.udf(add_bonus, IntegerType())

df = spark.createDataFrame(
    [(1, "Ana", 120000), (2, "Bob", 95000), (3, "Cara", None)],
    ["id", "name", "salary"],
)
df.withColumn("bonus", bonus_udf("salary")).show()`,
      input: `id, name, salary
1, Ana, 120000
2, Bob, 95000
3, Cara, null`,
      output: `+---+----+------+-----+
| id|name|salary|bonus|
+---+----+------+-----+
|  1| Ana|120000|12000|
|  2| Bob| 95000| 9500|
|  3|Cara|  NULL| NULL|
+---+----+------+-----+`,
      explanation: 'F.udf wraps the Python function and IntegerType declares the return type. Spark serializes each row, runs the function in a Python worker and sends the result back.',
      useCase: 'Logic that no built-in Spark function covers, such as calling a Python library.',
      tip: 'Always return the declared type and handle None. A mismatch fails at runtime, often with a cryptic error.'
    },
    {
      id: 'l-002',
      title: 'A UDF that returns an array',
      purpose: 'Return a complex type from a Python function.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import ArrayType, StringType`,
      code: `def split_name(full_name):
    if not full_name:
        return None
    parts = full_name.split()
    return [parts[0], parts[-1]]

split_udf = F.udf(split_name, ArrayType(StringType()))

df = spark.createDataFrame(
    [("Ana Maria Lopez",), ("Bob",), (None,)], ["full_name"]
)
df.withColumn("name_parts", split_udf("full_name")).show(truncate=False)`,
      input: `full_name
Ana Maria Lopez
Bob
null`,
      output: `+----------------+-------------+
|full_name       |name_parts   |
+----------------+-------------+
|Ana Maria Lopez |[Ana, Lopez] |
|Bob             |[Bob, Bob]   |
|NULL            |NULL         |
+----------------+-------------+`,
      explanation: 'ArrayType(StringType()) describes a list of strings. The function returns a Python list, which Spark converts to a Spark array.',
      useCase: 'Parsing a free-text field into structured pieces.',
      tip: 'Prefer split() and element_at() when the logic is simple. UDFs are slower and harder to optimize.'
    },
    {
      id: 'l-003',
      title: 'A vectorized Pandas UDF',
      purpose: 'Process a whole column with pandas instead of one row at a time.',
      difficulty: 'Intermediate',
      imports: `import pandas as pd
from pyspark.sql.functions import pandas_udf
from pyspark.sql.types import DoubleType`,
      code: `@pandas_udf(DoubleType())
def double_amount(s: pd.Series) -> pd.Series:
    return s * 2

df = spark.createDataFrame(
    [(1, 10.0), (2, 15.5), (3, None)], ["id", "amount"]
)
df.withColumn("doubled", double_amount("amount")).show()`,
      input: `id, amount
1, 10.0
2, 15.5
3, null`,
      output: `+---+------+-------+
| id|amount|doubled|
+---+------+-------+
|  1|  10.0|   20.0|
|  2|  15.5|   31.0|
|  3|  NULL|   NULL|
+---+------+-------+`,
      explanation: 'A pandas UDF receives a pandas Series (a batch of rows) and returns a Series. Apache Arrow moves the data, so the overhead per row is much lower than a classic UDF.',
      useCase: 'Vectorized math, string cleaning or model scoring over large columns.',
      tip: 'pandas and pyarrow must be installed on every executor. Return the declared type and keep the function pure.'
    },
    {
      id: 'l-004',
      title: 'Built-in function vs UDF',
      purpose: 'Compare the same transformation written both ways.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import StringType`,
      code: `df = spark.createDataFrame([("ana",), ("bob",)], ["name"])

upper_udf = F.udf(lambda s: s.upper() if s else None, StringType())

builtin = df.withColumn("upper_name", F.upper("name"))
udf_version = df.withColumn("upper_name", upper_udf("name"))

print("built-in:")
builtin.show()
print("udf:")
udf_version.show()`,
      input: `name
ana
bob`,
      output: `built-in:
+----+----------+
|name|upper_name|
+----+----------+
| ana|       ANA|
| bob|       BOB|
+----+----------+

udf:
+----+----------+
|name|upper_name|
+----+----------+
| ana|       ANA|
| bob|       BOB|
+----+----------+`,
      explanation: 'Both produce the same values. The built-in runs inside the JVM and can be optimized; the UDF ships every row to a Python worker.',
      useCase: 'Reviewing a UDF before adding it to a hot pipeline.',
      tip: 'Search pyspark.sql.functions first. If a built-in exists, the UDF is almost always the slower choice.'
    },
    {
      id: 'l-005',
      title: 'Reusable transformation functions',
      purpose: 'Compose small DataFrame-to-DataFrame functions into a pipeline.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `def trim_column(df, column):
    return df.withColumn(column, F.trim(F.col(column)))

def add_amount_band(df):
    return df.withColumn(
        "band", F.when(F.col("amount") >= 100, "high").otherwise("low")
    )

def prepare_orders(df):
    return df.transform(lambda d: trim_column(d, "status")).transform(add_amount_band)

orders = spark.createDataFrame(
    [(1, "  paid ", 120.0), (2, "paid", 40.0)],
    ["order_id", "status", "amount"],
)
prepare_orders(orders).show()`,
      input: `order_id, status, amount
1, "  paid ", 120.0
2, "paid", 40.0`,
      output: `+--------+------+------+----+
|order_id|status|amount|band|
+--------+------+------+----+
|       1|  paid| 120.0|high|
|       2|  paid|  40.0| low|
+--------+------+------+----+`,
      explanation: 'Each function takes a DataFrame and returns a new one. transform() chains them, and each step stays independently testable.',
      useCase: 'Sharing the same cleaning logic between a batch job and a streaming job.',
      tip: 'Do not perform actions inside transformation helpers. Keep them lazy so the whole chain is optimized together.'
    },
    {
      id: 'l-006',
      title: 'Error handling: bad parses and failing reads',
      purpose: 'Separate unparseable rows and catch a read error instead of crashing.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `raw = spark.createDataFrame(
    [("1", "10.5"), ("two", "20.0"), ("3", "bad")], ["id", "amount"]
)

parsed = raw.withColumn("id_int", F.col("id").try_cast("int")).withColumn(
    "amount_double", F.col("amount").try_cast("double")
)
good = parsed.dropna(subset=["id_int", "amount_double"])
bad = parsed.filter(F.col("id_int").isNull() | F.col("amount_double").isNull())

print("good rows:", good.count())
print("bad rows:", bad.count())
bad.show()

try:
    spark.read.csv("/does/not/exist").count()
except Exception as error:
    print("caught:", type(error).__name__)`,
      input: `id, amount
"1", "10.5"
"two", "20.0"
"3", "bad"`,
      output: `good rows: 1
bad rows: 2
+---+------+------+-------------+
| id|amount|id_int|amount_double|
+---+------+------+-------------+
|two|  20.0|  NULL|         20.0|
|  3|   bad|     3|         NULL|
+---+------+------+-------------+

caught: AnalysisException`,
      explanation: 'try_to_number returns null instead of throwing on a bad value, so invalid rows can be filtered into a quarantine set. The read of a missing path is caught at the driver.',
      useCase: 'Ingesting messy CSV exports without failing the whole batch.',
      tip: 'Validate and log the bad rows. Silently dropping them hides data loss.'
    },
    {
      id: 'l-007',
      title: 'mapPartitions basics',
      purpose: 'Run one setup per partition instead of one per row.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import Row`,
      code: `df = spark.createDataFrame(
    [(1, 10), (2, 20), (3, 30), (4, 40)], ["id", "value"]
).repartition(2)

def process_partition(rows):
    # Imagine opening one database connection here, once per partition.
    for row in rows:
        yield Row(id=row.id, doubled=row.value * 2)

result = df.rdd.mapPartitions(process_partition).toDF(["id", "doubled"])
result.orderBy("id").show()`,
      input: `id, value
1, 10
2, 20
3, 30
4, 40
(2 partitions)`,
      output: `+---+-------+
| id|doubled|
+---+-------+
|  1|     20|
|  2|     40|
|  3|     60|
|  4|     80|
+---+-------+`,
      explanation: 'mapPartitions gives your function an iterator over one whole partition. Any expensive setup runs once per partition rather than once per row.',
      useCase: 'Bulk-loading a partition into a database or reusing a model loaded per executor.',
      tip: 'The iterator can be huge, so stream it and never build a full list. Return an iterator, not a list, for large partitions.'
    },
    {
      id: 'l-008',
      title: 'Unit testing transformations with pytest',
      purpose: 'Write small, fast tests for your DataFrame functions.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `def clean_orders(df):
    return (
        df.filter(F.col("status") != "cancelled")
        .withColumn("amount", F.col("amount").cast("double"))
    )

def test_clean_orders_removes_cancelled():
    raw = spark.createDataFrame(
        [(1, 100.0, "paid"), (2, 50.0, "cancelled")],
        ["order_id", "amount", "status"],
    )
    result = clean_orders(raw)
    assert result.count() == 1
    assert result.first()["order_id"] == 1

def test_clean_orders_casts_amount():
    raw = spark.createDataFrame(
        [(3, "25", "paid")], ["order_id", "amount", "status"]
    )
    result = clean_orders(raw)
    assert result.first()["amount"] == 25.0

test_clean_orders_removes_cancelled()
test_clean_orders_casts_amount()
print("2 tests passed")`,
      input: `test data:
(1, 100.0, paid), (2, 50.0, cancelled)
(3, "25", paid)`,
      output: `2 tests passed`,
      explanation: 'Each test builds a tiny DataFrame, runs one transformation and asserts on the result. pytest discovers functions named test_* automatically when the file is saved as test_pipeline.py.',
      useCase: 'Catching a regression in a shared cleaning function before it reaches production.',
      tip: 'Create the SparkSession once in a session-scoped pytest fixture in conftest.py, and stop it when the test session ends.'
    },
    {
      id: 'l-009',
      title: 'Grouped pandas processing with applyInPandas',
      purpose: 'Run a pandas function once per group with the full group in memory.',
      difficulty: 'Advanced',
      imports: `import pandas as pd`,
      code: `def share_of_customer(pdf: pd.DataFrame) -> pd.DataFrame:
    pdf = pdf.copy()
    pdf["share"] = pdf["amount"] / pdf["amount"].sum()
    return pdf

schema = "customer_id long, txn_id long, amount double, share double"
df = spark.createDataFrame(
    [(1, 101, 10.0), (1, 102, 30.0), (2, 103, 20.0)],
    ["customer_id", "txn_id", "amount"],
)

result = df.groupBy("customer_id").applyInPandas(share_of_customer, schema=schema)
result.orderBy("customer_id", "txn_id").show()`,
      input: `customer_id, txn_id, amount
1, 101, 10.0
1, 102, 30.0
2, 103, 20.0`,
      output: `+-----------+------+------+-----+
|customer_id|txn_id|amount|share|
+-----------+------+------+-----+
|          1|   101|  10.0| 0.25|
|          1|   102|  30.0| 0.75|
|          2|   103|  20.0|  1.0|
+-----------+------+------+-----+`,
      explanation: 'applyInPandas hands each group as a pandas DataFrame to the function. The declared schema must include the grouping column and describe the returned columns exactly.',
      useCase: 'Per-customer or per-device calculations that are awkward with window functions, such as normalizing each group.',
      tip: 'A skewed group can be larger than executor memory. Filter or split the hot keys before using grouped pandas.'
    },
    {
      id: 'l-010',
      title: 'Register a UDF for Spark SQL',
      purpose: 'Use a Python function inside SQL queries and DataFrames.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql.types import StringType`,
      code: `spark.udf.register(
    "initials",
    lambda name: "".join(part[0].upper() for part in name.split()) if name else None,
    StringType(),
)

df = spark.createDataFrame(
    [("Ana Maria Lopez",), ("Bob",), (None,)], ["full_name"]
)
df.createOrReplaceTempView("people")

spark.sql("SELECT full_name, initials(full_name) AS initials FROM people").show()`,
      input: `full_name
Ana Maria Lopez
Bob
null`,
      output: `+----------------+--------+
|       full_name|initials|
+----------------+--------+
|Ana Maria Lopez |     AML|
|            Bob |       B|
|           NULL |    NULL|
+----------------+--------+`,
      explanation: 'spark.udf.register makes the Python function available under a SQL name with a declared return type. It can then be called from spark.sql like any built-in.',
      useCase: 'Analysts writing SQL who need one piece of Python logic.',
      tip: 'The registered name lives in the session. A UDF returning the wrong type fails only when a query runs.'
    }
  ]
};
