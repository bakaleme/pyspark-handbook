---
title: "PySpark cheat sheet"
summary: The PySpark 4.3.0 APIs you reach for every day, on one page.
---

## SparkSession

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder.appName("app")
    .master("local[*]")  # omit on a real cluster
    .config("spark.sql.shuffle.partitions", "8")
    .getOrCreate()
)
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.sparkContext.setLogLevel("WARN")
spark.stop()
```

> **Spark 4.3 baseline:** PySpark 4.3.0 requires **Python 3.11+** (Python 3.10 was dropped).
> **ANSI SQL mode is ON by default** (`spark.sql.ansi.enabled=true`): a bad cast raises an
> error instead of silently returning NULL, so use `try_cast` / `try_to_date` on dirty data.
> Prefer explicit imports — `from pyspark.sql import functions as F, types as T` — over
> `import *`, which shadows Python builtins like `sum` and `min`.

## Creating DataFrames

```python
from pyspark.sql import types as T

df = spark.createDataFrame([(1, "Ada", 100.0)], ["id", "name", "amount"])

schema = T.StructType([
    T.StructField("id", T.IntegerType()),
    T.StructField("name", T.StringType()),
])
df = spark.createDataFrame([(1, "Ada")], schema)

df = spark.range(0, 100, numPartitions=4)
df = spark.sql("SELECT 1 AS id, 'Ada' AS name")
```

## Selecting and filtering

```python
from pyspark.sql import functions as F

df.select("id", "name")
df.select(F.col("id"), (F.col("amount") * 2).alias("amount_x2"))
df.filter(F.col("amount") > 100)
df.where("amount > 100 AND name = 'Ada'")
df.filter(F.col("name").isin("Ada", "Grace"))
df.distinct()
df.dropDuplicates(["id"])
df.orderBy(F.col("amount").desc()).limit(10)
df.sample(fraction=0.1, seed=42)
```

## Adding and renaming columns

```python
df.withColumn("amount_x2", F.col("amount") * 2)
df.withColumnRenamed("name", "customer_name")
df.withColumn("band", F.when(F.col("amount") > 100, "high").otherwise("low"))
df.drop("amount", "band")
df.selectExpr("id", "amount * 2 AS amount_x2")
df.replace({"high": "HIGH"}, subset=["band"])
```

## Aggregations

```python
df.groupBy("department").agg(
    F.count("*").alias("n"),
    F.sum("salary").alias("total"),
    F.avg("salary").alias("mean"),
    F.min("salary").alias("lowest"),
    F.max("salary").alias("highest"),
    F.countDistinct("city").alias("cities"),
)
df.agg(F.sum("amount").alias("revenue")).first()[0]
df.groupBy("department").pivot("city").count()
```

## Joins

```python
a.join(b, on="id", how="inner")          # also left, right, full
a.join(b, a.id == b.order_id, "left")
a.join(b, ["id"], "left_semi")           # rows in a with a match
a.join(b, ["id"], "left_anti")           # rows in a without a match
a.crossJoin(b)
a.join(F.broadcast(b), "id", "left")     # force a broadcast join
a.join(b, a.k.eqNullSafe(b.k))           # null-safe key comparison
```

## Window functions

```python
from pyspark.sql import Window

w = Window.partitionBy("department").orderBy(F.col("salary").desc())
df.withColumn("rn", F.row_number().over(w))
df.withColumn("rank", F.rank().over(w))
df.withColumn("dense", F.dense_rank().over(w))
df.withColumn("prev", F.lag("salary").over(w))
df.withColumn("next", F.lead("salary").over(w))
df.withColumn("running", F.sum("salary").over(w.rowsBetween(Window.unboundedPreceding, Window.currentRow)))
df.withColumn("ma3", F.avg("salary").over(w.rowsBetween(-2, 0)))
df.withColumn("share", F.col("salary") / F.sum("salary").over(w))
```

## Dates and times

```python
df.withColumn("d", F.to_date("order_date", "yyyy-MM-dd"))
df.withColumn("ts", F.to_timestamp("order_time"))
df.withColumn("month", F.date_format("d", "yyyy-MM"))
df.withColumn("next_day", F.date_add("d", 1))
df.withColumn("plus_month", F.add_months("d", 1))
df.withColumn("age_days", F.datediff(F.current_date(), "d"))
df.withColumn("month_start", F.trunc("d", "month"))
F.current_date(), F.current_timestamp()
```

## Strings

```python
F.trim("name"), F.lower("name"), F.upper("name"), F.initcap("name")
F.concat_ws(" ", "first_name", "last_name")
F.substring("phone", 1, 3)
F.regexp_replace("phone", "[^0-9]", "")
F.split("tags", ",")
F.lpad("id", 6, "0")
F.length("name"), F.coalesce("nickname", "name")
```

## Null handling

```python
df.filter(F.col("city").isNull())
df.filter(F.col("city").isNotNull())
df.na.drop(subset=["id", "amount"])
df.na.fill({"amount": 0, "city": "unknown"})
F.coalesce("amount", F.lit(0))
F.when(F.col("amount").isNull(), 0).otherwise(F.col("amount"))
df.na.replace("N/A", None, subset=["city"])
```

## Arrays and JSON

```python
df.select(F.array("a", "b").alias("arr"))
df.withColumn("tags", F.split("tag_string", ","))
df.withColumn("tag", F.explode("tags"))
df.withColumn("n", F.size("tags"))
df.withColumn("has", F.array_contains("tags", "spark"))
df.withColumn("uniq", F.array_distinct("tags"))
df.withColumn("json", F.to_json(F.struct("id", "name")))
df.withColumn("parsed", F.from_json("json", "id INT, name STRING"))
df.withColumn("id_str", F.get_json_object("json", "$.id"))
```

## Reading data

```python
spark.read.csv(path, header=True, inferSchema=True)
spark.read.csv(path, header=True, schema=schema)
spark.read.json(path)
spark.read.parquet(path)
spark.read.orc(path)
spark.read.text(path)
spark.read.option("sep", ";").option("nullValue", "NA").csv(path)
spark.readStream.schema(schema).json(path)
```

## Writing data

```python
df.write.mode("overwrite").parquet(path)   # also append, ignore, errorifexists
df.write.mode("append").json(path)
df.write.option("compression", "snappy").orc(path)
df.write.partitionBy("status").parquet(path)
df.write.csv(path, header=True, sep=";")
df.write.saveAsTable("workspace.default.orders")  # Unity Catalog three-part name
df.writeStream.format("parquet").option("path", path).option("checkpointLocation", ckpt).start()
```

## Performance

```python
df.cache(); df.count(); df.unpersist()
df.repartition(8, "customer_id")
df.coalesce(2)
df.hint("broadcast")
F.broadcast(small_df)
df.explain("formatted")
spark.conf.set("spark.sql.shuffle.partitions", "200")
spark.conf.set("spark.sql.adaptive.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")
```

## Streaming

```python
stream = spark.readStream.schema(schema).json(path).withWatermark("event_time", "10 minutes")

query = (
    stream.groupBy(F.window("event_time", "5 minutes")).count()
    .writeStream.outputMode("append")
    .option("checkpointLocation", checkpoint)
    .trigger(processingTime="10 seconds")
    .start(path)
)
query.awaitTermination()
query.stop()
```

## Spark 4.3 highlights

```python
from pyspark.sql import functions as F

# VARIANT: parse JSON, read typed values, edit documents in place
v = F.parse_json(F.col("payload"))
F.variant_set(v, "$.status", F.lit("ready"))        # upsert a field
F.variant_insert(v, "$.priority", F.lit(2))         # new field (errors if it exists)
F.variant_delete(v, "$.meta.level")                 # remove a path
F.variant_array_append(v, "$.tags", F.lit("sql"))   # append to an array path
F.variant_strip_nulls(v)                            # drop null fields/elements
F.variant_get(v, "$.address.city", "STRING")        # typed read: STRING, DOUBLE, INT, ...
```

```sql
-- JSON_TABLE: shred a JSON array into typed rows, once per document row
SELECT d.order_id, t.sku, t.qty
FROM docs d,
LATERAL JSON_TABLE(d.doc, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty')) AS t;

-- ANSI UNNEST in FROM: expand an array column, one row per element
SELECT id, t.tag FROM products, LATERAL UNNEST(tags) AS t(tag);

-- ASOF JOIN: latest quote at or before each trade (opt-in, see below)
-- SET spark.sql.join.asofJoin.enabled=true;
SELECT t.trade_id, q.bid_price
FROM trades t
LEFT ASOF JOIN quotes q
  MATCH_CONDITION (t.trade_time >= q.quote_time)
  ON t.symbol = q.symbol;
```

```python
from pyspark.sql import Window

# counter_diff: cumulative counter -> per-interval deltas (NULL on first row / reset)
w = Window.partitionBy("metric").orderBy("ts")
F.counter_diff("counter").over(w)

F.jaro_winkler_similarity("name_a", "name_b")                      # fuzzy score 0.0-1.0
df.groupBy("department").agg(F.collect_union("tags"))              # distinct union per group

left.zip(right)   # DataFrame.zip: both sides MUST derive from the same base DataFrame

spark.conf.set("spark.sql.timeType.enabled", "true")               # TIME(p), p <= 9, opt-in
spark.sql("SELECT CAST(TIME '09:30:15.123' AS TIME(9)), LOCALTIME(3)")

spark.conf.set("spark.sql.optimizer.singleTaskExecution.enabled", "true")  # Project Feather, small data
```

```python
# Zero-pandas Arrow UDF
import pyarrow as pa
import pyarrow.compute as pc
from pyspark.sql import types as T

@F.arrow_udf(returnType=T.StringType())
def shout(s: pa.Array) -> pa.Array:
    return pc.ascii_upper(s)
```

```python
# Streaming Real-Time Mode (Spark 4.3) and Spark Declarative Pipelines Auto CDC
.trigger(realTime="5 minutes")   # on writeStream: stateful real-time mode, ~100-150 ms P99
```

Declarative Pipelines (SDP) **Auto CDC** applies source changes to a target table for you,
including SCD Type 2 history (`STORED AS SCD TYPE 2`, Python `stored_as_scd_type=2`).

## Spark SQL and tables

```python
df.createOrReplaceTempView("employees")   # idempotent on reruns; session-only

# Parameterized SQL: bind values with args, never f-string them in (injection-safe)
spark.sql(
    "SELECT id, name FROM employees WHERE salary > :min_salary",
    args={"min_salary": 60000},
)

# Managed table: Spark owns the data location; DROP TABLE deletes data + metadata
df.write.mode("overwrite").saveAsTable("workspace.default.orders")

# External table: you own the path; DROP TABLE removes metadata only, files remain
df.write.mode("overwrite").option("path", "/lake/orders").saveAsTable("workspace.default.orders_ext")
```

On versioned tables (for example Delta), Spark SQL also supports `@vN` time travel:
`SELECT * FROM workspace.default.orders VERSION AS OF 3` reads version 3 of the table
(the compact form for an unqualified name is `orders@v3`).

## Databricks Free Edition quick reference

- **Compute:** Serverless compute in Databricks Free Edition — no cluster to create or wait for.
- **Namespaces:** Unity Catalog three-level names, `catalog.schema.table`
  (for example `workspace.default.orders`); Delta Lake is the default format.
- **Files:** Unity Catalog Volumes at `/Volumes/workspace/default/<volume>/file.csv`,
  instead of the legacy DBFS `/FileStore` paths.
- **Notebooks:** `%sql` runs a SQL cell, `%md` writes Markdown; Python cells use the DataFrame API.
- **Display:** `display(df)` is Databricks notebook-only sugar; portable PySpark uses `df.show()`.
  `createOrReplaceTempView` + parameterized `spark.sql(..., args=...)` works in both places.
- **Go deeper:** [Managed vs external tables](lessons/08-reading-and-writing-data/managed-vs-external-tables.html),
  [Spark SQL and temporary views](lessons/08-reading-and-writing-data/spark-sql-and-temp-views.html), and the
  runnable Cookbook examples [Create managed and external tables and compare them](cookbook.html#n-012) and
  [Query a temp view with parameterized spark.sql](cookbook.html#n-011).
