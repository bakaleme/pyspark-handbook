export default {
  category: 'J',
  name: 'Performance',
  examples: [
    {
      id: 'j-001',
      title: 'repartition vs coalesce',
      purpose: 'See how each call changes the number of partitions.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.range(0, 100, numPartitions=4).select(F.col("id"))

print("original partitions:", df.rdd.getNumPartitions())
print("after repartition(8):", df.repartition(8).rdd.getNumPartitions())
print("after coalesce(3):", df.coalesce(3).rdd.getNumPartitions())
print("after coalesce(16):", df.coalesce(16).rdd.getNumPartitions())`,
      input: `df = range 0..99 with 4 partitions`,
      output: `original partitions: 4
after repartition(8): 8
after coalesce(3): 3
after coalesce(16): 4`,
      explanation: 'repartition can increase or decrease partitions and performs a full shuffle. coalesce only merges neighbouring partitions, so it can decrease the count but never increase it.',
      useCase: 'repartition to spread skewed work or to control file count; coalesce right before a write to merge files cheaply.',
      tip: 'coalesce(16) on 4 partitions silently keeps 4. Check the count if you expect more parallelism.'
    },
    {
      id: 'j-002',
      title: 'Cache a DataFrame that is reused',
      purpose: 'Avoid recomputing the same DataFrame for every action.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.range(0, 1000, numPartitions=4).withColumn(
    "squared", F.col("id") * F.col("id")
)

print("is_cached before:", df.is_cached)
df.cache()
print("is_cached after cache():", df.is_cached)

print("count:", df.count())
print("sum of squares:", df.agg(F.sum("squared")).first()[0])
print("count again:", df.count())

df.unpersist()
print("is_cached after unpersist():", df.is_cached)`,
      input: `ids 0..999, squared column computed from id`,
      output: `is_cached before: False
is_cached after cache(): True
count: 1000
sum of squares: 332833500
count again: 1000
is_cached after unpersist(): False`,
      explanation: 'cache() stores the computed rows in executor memory. The first action fills the cache; later actions reuse it instead of recomputing the lineage.',
      useCase: 'A filtered DataFrame used by several aggregations or joins in one job.',
      tip: 'cache() is lazy: nothing is cached until an action runs. Always unpersist when you are done to free memory.'
    },
    {
      id: 'j-003',
      title: 'Persist with a storage level and unpersist',
      purpose: 'Choose where cached data lives and release it explicitly.',
      difficulty: 'Intermediate',
      imports: `from pyspark import StorageLevel`,
      code: `df = spark.createDataFrame(
    [(i, "row" + str(i)) for i in range(10)], ["id", "label"]
)

df.persist(StorageLevel.MEMORY_AND_DISK)
print("is_cached after persist:", df.is_cached)
print("count:", df.count())
print("count again:", df.count())

df.unpersist()
print("is_cached after unpersist:", df.is_cached)`,
      input: `10 rows: (0, row0) ... (9, row9)`,
      output: `is_cached after persist: True
count: 10
count again: 10
is_cached after unpersist: False`,
      explanation: 'persist lets you pick a StorageLevel. MEMORY_AND_DISK keeps partitions in memory and spills to disk when memory fills up.',
      useCase: 'Long-running jobs where the cached data may not fit in memory.',
      tip: 'The default cache() is MEMORY_AND_DISK in PySpark, not MEMORY_ONLY. Persisting data you use only once just wastes memory.'
    },
    {
      id: 'j-004',
      title: 'Broadcast a small table into a join',
      purpose: 'Send a small lookup table to every executor and avoid a shuffle.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `orders = spark.createDataFrame(
    [(1, 101, 250.0), (2, 102, 100.0), (3, 101, 75.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [(101, "Ana"), (102, "Bob")],
    ["customer_id", "name"],
)

joined = orders.join(F.broadcast(customers), "customer_id", "left")
joined.orderBy("order_id").show()`,
      input: `orders:
1, 101, 250.0
2, 102, 100.0
3, 101, 75.0
customers:
101, Ana
102, Bob`,
      output: `+-----------+--------+------+----+
|customer_id|order_id|amount|name|
+-----------+--------+------+----+
|        101|       1| 250.0| Ana|
|        102|       2| 100.0| Bob|
|        101|       3|  75.0| Ana|
+-----------+--------+------+----+`,
      explanation: 'The broadcast hint copies the small customers table to every executor. Each executor joins its local orders partitions without exchanging rows.',
      useCase: 'Joining a fact table with a small dimension such as a country or product lookup.',
      tip: 'Only broadcast tables that fit comfortably in executor memory. A huge broadcast table causes out-of-memory errors.'
    },
    {
      id: 'j-005',
      title: 'Read a query plan with explain',
      purpose: 'Inspect what Spark will actually run before tuning it.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, "Ana", 120000), (2, "Bob", 95000), (3, "Cara", 87000)],
    ["id", "name", "salary"],
)

result = df.filter(F.col("salary") > 90000).select("name", "salary")
result.explain()`,
      input: `employees: (1, Ana, 120000), (2, Bob, 95000), (3, Cara, 87000)`,
      output: `== Physical Plan ==
*(1) Project [name#10, salary#11L]
+- *(1) Filter (isnotnull(salary#11L) AND (salary#11L > 90000))
   +- *(1) Scan ExistingRDD[id#9L, name#10, salary#11L]`,
      explanation: 'explain() prints the physical plan. The star means whole-stage code generation is on, and the operators are read bottom-up: scan, filter, project.',
      useCase: 'Checking whether a filter was pushed down or a join became a broadcast join.',
      tip: 'Use explain("formatted") for a plan with each operator explained, or explain(True) for the analyzed and optimized plans too. Column ids in the output vary between runs.'
    },
    {
      id: 'j-006',
      title: 'Tune Adaptive Query Execution (AQE)',
      purpose: 'Inspect and enable the AQE features that fix bad runtime plans.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `print("AQE enabled:", spark.conf.get("spark.sql.adaptive.enabled"))
print("coalesce partitions:", spark.conf.get("spark.sql.adaptive.coalescePartitions.enabled"))
print("skew join:", spark.conf.get("spark.sql.adaptive.skewJoin.enabled"))

spark.conf.set("spark.sql.adaptive.coalescePartitions.enabled", "true")
spark.conf.set("spark.sql.adaptive.skewJoin.enabled", "true")

df = spark.range(0, 1000, numPartitions=8).withColumn("k", F.col("id") % 100)
df.groupBy("k").count().orderBy("k").show(5)`,
      input: `1000 ids split into 8 partitions, k = id % 100`,
      output: `AQE enabled: true
coalesce partitions: true
skew join: true
+---+-----+
|  k|count|
+---+-----+
|  0|   10|
|  1|   10|
|  2|   10|
|  3|   10|
|  4|   10|
+---+-----+
only showing top 5 rows`,
      explanation: 'AQE re-plans parts of the query at runtime using real statistics. It can merge tiny shuffle partitions, split huge skewed ones, and turn a sort-merge join into a broadcast join.',
      useCase: 'Most jobs: leave AQE on, then tune its thresholds when a shuffle or skew problem remains.',
      tip: 'AQE cannot fix a missing partition filter or an expensive Python UDF. Fix those first, then tune AQE.'
    },
    {
      id: 'j-007',
      title: 'Mitigate data skew by salting a key',
      purpose: 'Spread one hot key across several partitions during a join.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `orders = spark.createDataFrame(
    [(1, 101, 10.0), (2, 101, 20.0), (3, 101, 30.0), (4, 101, 40.0),
     (5, 102, 5.0), (6, 103, 7.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [(101, "Ana"), (102, "Bob"), (103, "Cara")],
    ["customer_id", "name"],
)

salt_buckets = 4
salted_orders = orders.withColumn(
    "salt", (F.rand(seed=42) * salt_buckets).cast("int")
)
salted_customers = customers.withColumn(
    "salt", F.explode(F.array([F.lit(i) for i in range(salt_buckets)]))
)

joined = salted_orders.join(salted_customers, ["customer_id", "salt"]).drop("salt")
joined.groupBy("customer_id").agg(F.sum("amount").alias("total")).orderBy("customer_id").show()`,
      input: `orders: customer 101 has 4 rows (the hot key), 102 and 103 have 1 each
customers: 101 Ana, 102 Bob, 103 Cara`,
      output: `+-----------+-----+
|customer_id|total|
+-----------+-----+
|        101|100.0|
|        102|  5.0|
|        103|  7.0|
+-----------+-----+`,
      explanation: 'Each order gets a random salt bucket and each customer row is replicated for every bucket. The hot key is now split across four join keys instead of one.',
      useCase: 'Joining a fact table where a handful of keys hold most of the rows, such as one giant customer.',
      tip: 'Salt only the skewed side and keep the bucket count small. Salting everything adds a lot of extra rows.'
    },
    {
      id: 'j-008',
      title: 'Check predicate pushdown',
      purpose: 'Confirm a filter is pushed into the Parquet scan instead of reading everything.',
      difficulty: 'Intermediate',
      imports: `import tempfile
from pyspark.sql import functions as F`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/employees.parquet"

data = [(1, "Ana", 120000), (2, "Bob", 95000), (3, "Cara", 87000)]
spark.createDataFrame(data, ["id", "name", "salary"]).write.mode("overwrite").parquet(path)

df = spark.read.parquet(path).filter(F.col("salary") > 100000)
df.show()
df.explain()`,
      input: `Parquet table with salaries 120000, 95000, 87000`,
      output: `+---+----+------+
| id|name|salary|
+---+----+------+
|  1| Ana|120000|
+---+----+------+

== Physical Plan ==
*(1) Filter (isnotnull(salary#7L) AND (salary#7L > 100000))
+- *(1) ColumnarToRow
   +- FileScan parquet [id#5L,name#6,salary#7L]
         PushedFilters: [IsNotNull(salary), GreaterThan(salary,100000)], ReadSchema: struct<id:bigint,name:string,salary:bigint>`,
      explanation: 'The PushedFilters line shows Spark sends the salary condition to the file scan. Parquet row groups that cannot match are skipped before rows are decoded.',
      useCase: 'Every analytics query over a large Parquet table.',
      tip: 'Pushdown works best on simple comparisons against a column. Wrapping the column in a UDF or casting it can block pushdown. Column ids in the plan vary between runs.'
    },
    {
      id: 'j-009',
      title: 'Partition pruning',
      purpose: 'Read only the partition directories a filter actually needs.',
      difficulty: 'Intermediate',
      imports: `import tempfile
from pyspark.sql import functions as F`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/events"

df = spark.createDataFrame(
    [("2023-12-31", 1), ("2024-01-01", 2), ("2024-01-02", 3)],
    ["event_date", "event_id"],
).withColumn("year", F.year("event_date"))
df.write.mode("overwrite").partitionBy("year").parquet(path)

query = spark.read.parquet(path).filter(F.col("year") == 2024)
print("rows:", query.count())
query.explain()`,
      input: `events:
2023-12-31, 1
2024-01-01, 2
2024-01-02, 3`,
      output: `rows: 2
== Physical Plan ==
*(1) ColumnarToRow
+- FileScan parquet [event_date#20,event_id#21L,year#22]
      PartitionFilters: [isnotnull(year#22), (year#22 = 2024)],
      PushedFilters: [], ReadSchema: struct<event_date:string,event_id:bigint,year:int>`,
      explanation: 'Because year is a partition column, the filter on year=2024 appears as a PartitionFilter. Spark skips the year=2023 directory completely.',
      useCase: 'Date-partitioned tables queried with a date range.',
      tip: 'Filter directly on the partition column. A function around it, such as filter(year(event_date) == 2024), hides it from pruning. Column ids in the plan vary between runs.'
    },
    {
      id: 'j-010',
      title: 'Handle many small files',
      purpose: 'See how Spark groups small files into partitions and how to compact them.',
      difficulty: 'Advanced',
      imports: `import os
import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
df = spark.range(0, 1000, numPartitions=8)

before_dir = out_dir + "/before"
df.write.mode("overwrite").parquet(before_dir)
before_files = [n for n in os.listdir(before_dir) if n.endswith(".parquet")]
print("files before:", len(before_files))

after_dir = out_dir + "/after"
df.coalesce(2).write.mode("overwrite").parquet(after_dir)
after_files = [n for n in os.listdir(after_dir) if n.endswith(".parquet")]
print("files after:", len(after_files))
print("rows:", spark.read.parquet(after_dir).count())`,
      input: `1000 ids in 8 partitions`,
      output: `files before: 8
files after: 2
rows: 1000`,
      explanation: 'Each partition becomes one output file, so 8 partitions give 8 files. coalesce(2) merges them into two files without a shuffle, and all 1000 rows are still written.',
      useCase: 'A table built from thousands of small streaming or daily files.',
      tip: 'Too many small files slows down planning and opens too many handles. Compact to files of roughly 128-512 MB, and never coalesce a huge dataset to 1.'
    },
    {
      id: 'j-011',
      title: 'Avoid collect on large DataFrames',
      purpose: 'Use actions that return a small result instead of pulling every row to the driver.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.range(0, 100000, numPartitions=4).withColumn("group", F.col("id") % 3)

print("count:", df.count())
print("max id:", df.agg(F.max("id")).first()[0])
print("first 3 ids:", [row.id for row in df.take(3)])

df.groupBy("group").count().orderBy("group").show()`,
      input: `ids 0..99999 with group = id % 3`,
      output: `count: 100000
max id: 99999
first 3 ids: [0, 1, 2]
+-----+-----+
|group|count|
+-----+-----+
|    0|33334|
|    1|33333|
|    2|33333|
+-----+-----+`,
      explanation: 'collect() returns every row to the driver, which can exhaust driver memory. count(), agg() and take(n) answer most questions with a tiny result.',
      useCase: 'Writing a summary value or a small sample to a log instead of the full dataset.',
      tip: 'If you really need all rows on the driver, write them to a file or increase driver memory. Never collect inside a loop over a large table.'
    },
    {
      id: 'j-012',
      title: 'Tune shuffle partitions',
      purpose: 'Control how many tasks a wide transformation produces.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `spark.conf.set("spark.sql.adaptive.enabled", "false")
spark.conf.set("spark.sql.shuffle.partitions", "8")

df = spark.range(0, 1000, numPartitions=4).withColumn("k", F.col("id") % 10)
agg = df.groupBy("k").count()

print("shuffle partitions:", agg.rdd.getNumPartitions())
agg.orderBy("k").show(5)

spark.conf.set("spark.sql.adaptive.enabled", "true")`,
      input: `1000 ids, k = id % 10`,
      output: `shuffle partitions: 8
+---+-----+
|  k|count|
+---+-----+
|  0|  100|
|  1|  100|
|  2|  100|
|  3|  100|
|  4|  100|
+---+-----+
only showing top 5 rows`,
      explanation: 'groupBy shuffles rows by key, and the shuffle produces spark.sql.shuffle.partitions partitions. AQE is disabled here so the count stays exactly 8.',
      useCase: 'A job with too many tiny shuffle tasks (200 default partitions on small data) or too few huge ones.',
      tip: 'Leave AQE on and let it coalesce shuffle partitions automatically. Set the value manually only when AQE cannot help.'
    }
  ]
};
