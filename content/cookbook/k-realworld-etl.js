export default {
  category: 'K',
  name: 'Real-World ETL',
  examples: [
    {
      id: 'k-001',
      title: 'Full refresh of a target table',
      purpose: 'Rebuild the target from the source snapshot and drop everything stale.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
source_path = out_dir + "/source"
target_path = out_dir + "/target"

source = spark.createDataFrame(
    [(1, "Ana", 100), (2, "Bob", 200)], ["id", "name", "amount"]
)
source.write.mode("overwrite").parquet(source_path)

def full_refresh():
    df = spark.read.parquet(source_path)
    df.write.mode("overwrite").parquet(target_path)

full_refresh()
print("after first load:", spark.read.parquet(target_path).count())

updated = spark.createDataFrame(
    [(1, "Ana", 150), (2, "Bob", 200), (3, "Cara", 300)],
    ["id", "name", "amount"],
)
updated.write.mode("overwrite").parquet(source_path)
full_refresh()

spark.read.parquet(target_path).orderBy("id").show()`,
      input: `first source snapshot:
1, Ana, 100
2, Bob, 200
second source snapshot:
1, Ana, 150
2, Bob, 200
3, Cara, 300`,
      output: `after first load: 2
+---+----+------+
| id|name|amount|
+---+----+------+
|  1| Ana|   150|
|  2| Bob|   200|
|  3|Cara|   300|
+---+----+------+`,
      explanation: 'A full refresh ignores what was in the target and writes the current source snapshot. Deleted source rows disappear and changed rows are replaced.',
      useCase: 'Small dimension tables, or any table where correctness matters more than cost.',
      tip: 'Full refresh reprocesses everything, so it gets expensive as the source grows. Use it for small tables or as a recovery mechanism.'
    },
    {
      id: 'k-002',
      title: 'Incremental load with a high-water mark',
      purpose: 'Load only rows newer than the newest timestamp already in the target.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `target = spark.createDataFrame(
    [(1, "2024-01-01 10:00:00"), (2, "2024-01-02 09:00:00")],
    ["id", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))

source = spark.createDataFrame(
    [
        (1, "2024-01-01 10:00:00"),
        (2, "2024-01-02 09:00:00"),
        (3, "2024-01-03 08:00:00"),
        (4, "2024-01-04 12:30:00"),
    ],
    ["id", "updated_at"],
).withColumn("updated_at", F.to_timestamp("updated_at"))

high_water_mark = target.agg(F.max("updated_at")).first()[0]
print("high-water mark:", high_water_mark)

new_rows = source.filter(F.col("updated_at") > F.lit(high_water_mark))
new_rows.orderBy("id").show()

merged = target.unionByName(new_rows)
print("rows in target after load:", merged.count())`,
      input: `target already has:
1, 2024-01-01 10:00:00
2, 2024-01-02 09:00:00
source contains ids 1-4 with updated_at up to 2024-01-04 12:30:00`,
      output: `high-water mark: 2024-01-02 09:00:00
+---+-------------------+
| id|         updated_at|
+---+-------------------+
|  3|2024-01-03 08:00:00|
|  4|2024-01-04 12:30:00|
+---+-------------------+

rows in target after load: 4`,
      explanation: 'The max updated_at in the target is the high-water mark. Filtering the source with it loads only new rows, so each run reads less data.',
      useCase: 'Append-mostly event and log tables loaded on a schedule.',
      tip: 'Use >= plus deduplication if timestamps can tie, otherwise you may miss rows that share the boundary timestamp.'
    },
    {
      id: 'k-003',
      title: 'Deduplicate raw events',
      purpose: 'Keep one row per event id, choosing the latest ingested copy.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `raw = spark.createDataFrame(
    [
        (1, "click", "2024-01-01 10:00:00"),
        (1, "click", "2024-01-01 10:00:05"),
        (2, "view", "2024-01-01 10:01:00"),
        (2, "view", "2024-01-01 10:01:03"),
        (3, "buy", "2024-01-01 10:02:00"),
    ],
    ["event_id", "event_type", "ingested_at"],
).withColumn("ingested_at", F.to_timestamp("ingested_at"))

print("raw rows:", raw.count())

w = Window.partitionBy("event_id").orderBy(F.col("ingested_at").desc())
deduped = raw.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

print("deduplicated rows:", deduped.count())
deduped.orderBy("event_id").show()`,
      input: `event_id, event_type, ingested_at
1, click, 2024-01-01 10:00:00
1, click, 2024-01-01 10:00:05
2, view,  2024-01-01 10:01:00
2, view,  2024-01-01 10:01:03
3, buy,   2024-01-01 10:02:00`,
      output: `raw rows: 5
deduplicated rows: 3
+--------+----------+-------------------+
|event_id|event_type|        ingested_at|
+--------+----------+-------------------+
|       1|     click|2024-01-01 10:00:05|
|       2|      view|2024-01-01 10:01:03|
|       3|       buy|2024-01-01 10:02:00|
+--------+----------+-------------------+`,
      explanation: 'row_number over each event_id ordered by ingestion time labels the newest copy as 1. Keeping rn = 1 leaves one deterministic row per event.',
      useCase: 'Exactly-once-ish processing when the source can deliver the same event twice.',
      tip: 'dropDuplicates(["event_id"]) is shorter but keeps an arbitrary row. Use a window when the choice matters.'
    },
    {
      id: 'k-004',
      title: 'Latest record per key',
      purpose: 'Get the most recent transaction for each customer.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `transactions = spark.createDataFrame(
    [
        (101, 1, 50.0, "2024-01-01 10:00:00", "paid"),
        (102, 1, 70.0, "2024-02-01 09:30:00", "paid"),
        (103, 2, 20.0, "2024-01-15 12:00:00", "failed"),
        (104, 2, 25.0, "2024-03-01 08:00:00", "paid"),
    ],
    ["txn_id", "customer_id", "amount", "txn_time", "status"],
).withColumn("txn_time", F.to_timestamp("txn_time"))

w = Window.partitionBy("customer_id").orderBy(F.col("txn_time").desc())
latest = transactions.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

latest.orderBy("customer_id").show()`,
      input: `txn_id, customer_id, amount, txn_time, status
101, 1, 50.0, 2024-01-01 10:00:00, paid
102, 1, 70.0, 2024-02-01 09:30:00, paid
103, 2, 20.0, 2024-01-15 12:00:00, failed
104, 2, 25.0, 2024-03-01 08:00:00, paid`,
      output: `+------+-----------+------+-------------------+------+
|txn_id|customer_id|amount|           txn_time|status|
+------+-----------+------+-------------------+------+
|   102|          1|  70.0|2024-02-01 09:30:00|  paid|
|   104|          2|  25.0|2024-03-01 08:00:00|  paid|
+------+-----------+------+-------------------+------+`,
      explanation: 'The window is partitioned per customer and sorted by time descending. row_number 1 is the latest transaction for that customer.',
      useCase: 'Feeding a customer dimension with the current status of each customer.',
      tip: 'Ties on txn_time make the winner arbitrary. Add a unique tie-breaker such as txn_id to the orderBy.'
    },
    {
      id: 'k-005',
      title: 'SCD Type 1: overwrite attributes',
      purpose: 'Update changed attributes in place, keeping no history.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `target = spark.createDataFrame(
    [(1, "Ana", "Berlin"), (2, "Bob", "Paris")], ["id", "name", "city"]
)
incoming = spark.createDataFrame(
    [(1, "Ana", "Munich"), (3, "Cara", "Rome")], ["id", "name", "city"]
)

inc = incoming.withColumnRenamed("name", "new_name").withColumnRenamed("city", "new_city")
joined = target.join(inc, "id", "full_outer")

result = joined.select(
    "id",
    F.coalesce("new_name", "name").alias("name"),
    F.coalesce("new_city", "city").alias("city"),
).orderBy("id")
result.show()`,
      input: `target:
1, Ana, Berlin
2, Bob, Paris
incoming:
1, Ana, Munich
3, Cara, Rome`,
      output: `+---+----+------+
| id|name|  city|
+---+----+------+
|  1| Ana|Munich|
|  2| Bob| Paris|
|  3|Cara|  Rome|
+---+----+------+`,
      explanation: 'A full outer join brings target and incoming together. coalesce prefers the incoming value when present, so changed rows are overwritten and new rows are inserted.',
      useCase: 'Reference data where only the current value matters, such as a customer address list.',
      tip: 'SCD1 destroys history. If anyone ever needs the previous value, use SCD Type 2 instead.'
    },
    {
      id: 'k-006',
      title: 'SCD Type 2: keep row history',
      purpose: 'Close the old version and insert a new one when an attribute changes.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `target = spark.createDataFrame(
    [
        (1, "Ana", "Berlin", "2024-01-01", True),
        (2, "Bob", "Paris", "2024-01-01", True),
    ],
    ["id", "name", "city", "effective_date", "is_current"],
).withColumn("effective_date", F.to_date("effective_date")).withColumn(
    "end_date", F.lit(None).cast("date")
).select("id", "name", "city", "effective_date", "end_date", "is_current")

incoming = spark.createDataFrame(
    [(1, "Ana", "Munich"), (2, "Bob", "Paris"), (3, "Cara", "Rome")],
    ["id", "name", "city"],
).withColumn("new_date", F.to_date(F.lit("2024-03-01")))

current = target.filter("is_current")

changed = incoming.alias("i").join(
    current.alias("c"), F.col("i.id") == F.col("c.id"), "left"
).filter(
    F.col("c.id").isNull()
    | (F.col("i.city") != F.col("c.city"))
    | (F.col("i.name") != F.col("c.name"))
).select(
    F.col("i.id").alias("id"),
    F.col("i.name").alias("name"),
    F.col("i.city").alias("city"),
    F.col("i.new_date").alias("new_date"),
)

expired = current.join(changed.select("id", "new_date"), "id").withColumn(
    "end_date", F.date_sub("new_date", 1)
).withColumn("is_current", F.lit(False)).drop("new_date")

inserted = changed.select(
    "id", "name", "city", F.col("new_date").alias("effective_date")
).withColumn("end_date", F.lit(None).cast("date")).withColumn(
    "is_current", F.lit(True)
)

result = target.join(changed.select("id"), "id", "left_anti").unionByName(
    expired
).unionByName(inserted).orderBy("id", "effective_date")

result.show(truncate=False)`,
      input: `current target:
1, Ana, Berlin, from 2024-01-01
2, Bob, Paris,  from 2024-01-01
incoming on 2024-03-01:
1, Ana, Munich
2, Bob, Paris
3, Cara, Rome`,
      output: `+---+----+------+--------------+----------+----------+
|id |name|city  |effective_date|end_date  |is_current|
+---+----+------+--------------+----------+----------+
|1  |Ana |Berlin|2024-01-01    |2024-02-29|false     |
|1  |Ana |Munich|2024-03-01    |NULL      |true      |
|2  |Bob |Paris |2024-01-01    |NULL      |true      |
|3  |Cara|Rome  |2024-03-01    |NULL      |true      |
+---+----+------+--------------+----------+----------+`,
      explanation: 'Rows whose attributes changed are expired by setting end_date to the day before the new version, and a new current row is inserted. Unchanged and new keys are handled too.',
      useCase: 'Auditing dimensions such as customer segments or product prices over time.',
      tip: 'A late change with an older effective date needs extra care: re-sort by date and recompute the end dates of neighbouring versions.'
    },
    {
      id: 'k-007',
      title: 'Handle late-arriving data',
      purpose: 'Rebuild the affected date partitions when a batch contains old events.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `target = spark.createDataFrame(
    [(1, "2024-01-02", 100.0), (2, "2024-01-03", 50.0)],
    ["event_id", "event_date", "amount"],
)
source = spark.createDataFrame(
    [(3, "2024-01-02", 25.0), (4, "2024-01-04", 75.0)],
    ["event_id", "event_date", "amount"],
)

late_dates = [
    row.event_date
    for row in source.select("event_date").distinct().orderBy("event_date").collect()
]
print("dates in this batch:", late_dates)

affected = target.filter(F.col("event_date").isin(late_dates))
rebuilt = affected.unionByName(source).dropDuplicates(["event_id"])

result = (
    target.filter(~F.col("event_date").isin(late_dates))
    .unionByName(rebuilt)
    .orderBy("event_id")
)
result.show()
print("rows:", result.count())`,
      input: `target:
1, 2024-01-02, 100.0
2, 2024-01-03, 50.0
new batch (contains a late event for 2024-01-02):
3, 2024-01-02, 25.0
4, 2024-01-04, 75.0`,
      output: `dates in this batch: ['2024-01-02', '2024-01-04']
+--------+----------+------+
|event_id|event_date|amount|
+--------+----------+------+
|       1|2024-01-02| 100.0|
|       2|2024-01-03|  50.0|
|       3|2024-01-02|  25.0|
|       4|2024-01-04|  75.0|
+--------+----------+------+

rows: 4`,
      explanation: 'The batch touches 2024-01-02 even though it is newer than that date. The fix reprocesses the whole affected partition from the target plus the batch, instead of blindly appending.',
      useCase: 'Mobile or offline clients that send events hours or days after they happened.',
      tip: 'Appending a late row is fine for immutable events, but aggregations and SCD tables must recompute the affected partitions.'
    },
    {
      id: 'k-008',
      title: 'Validate the incoming schema',
      purpose: 'Fail fast when a source file is missing columns or changes types.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `expected = {"id": "bigint", "name": "string", "amount": "double"}

def schema_errors(df):
    actual = {field.name: field.dataType.simpleString() for field in df.schema.fields}
    return [
        column + ": expected " + expected[column] + ", got " + actual.get(column, "missing")
        for column in expected
        if actual.get(column) != expected[column]
    ]

good = spark.createDataFrame([(1, "Ana", 10.0)], ["id", "name", "amount"])
bad = spark.createDataFrame([(1, "Ana")], ["id", "name"])

print("good:", schema_errors(good) or "no errors")
print("bad:", schema_errors(bad))
print("rows with null amount:", good.filter(F.col("amount").isNull()).count())`,
      input: `expected columns: id bigint, name string, amount double
good df: (1, Ana, 10.0)
bad df:  (1, Ana)  -- amount is missing`,
      output: `good: no errors
bad: ['amount: expected double, got missing']
rows with null amount: 0`,
      explanation: 'The helper compares the DataFrame schema against the contract and returns one message per mismatch. An empty list means the data is safe to process.',
      useCase: 'The first step of every pipeline that reads files produced by another team.',
      tip: 'Raise an error on a non-empty result instead of continuing. Bad schema silently produces nulls downstream.'
    },
    {
      id: 'k-009',
      title: 'Data quality checks with quarantine',
      purpose: 'Separate invalid rows from clean rows before loading.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `raw = spark.createDataFrame(
    [(1, 10, 100.0), (2, 11, -5.0), (3, None, 50.0), (1, 10, 100.0)],
    ["txn_id", "customer_id", "amount"],
)

null_rows = raw.filter(F.col("customer_id").isNull() | F.col("amount").isNull())
range_rows = raw.filter(F.col("amount") <= 0)
bad = null_rows.unionByName(range_rows).select("txn_id").distinct()

duplicate_ids = raw.groupBy("txn_id").count().filter(F.col("count") > 1)

print("quarantined ids:", sorted(r.txn_id for r in bad.collect()))
print("duplicate ids:", sorted(r.txn_id for r in duplicate_ids.collect()))

valid = raw.join(bad, "txn_id", "left_anti")
clean = valid.dropDuplicates(["txn_id"])
print("clean rows:", clean.count())
clean.orderBy("txn_id").show()`,
      input: `txn_id, customer_id, amount
1, 10, 100.0
2, 11, -5.0
3, null, 50.0
1, 10, 100.0`,
      output: `quarantined ids: [2, 3]
duplicate ids: [1]
clean rows: 1
+------+-----------+------+
|txn_id|customer_id|amount|
+------+-----------+------+
|     1|         10| 100.0|
+------+-----------+------+`,
      explanation: 'Rows failing null or range rules are quarantined by id, duplicates are reported, and the remaining rows are deduplicated before loading.',
      useCase: 'A silver layer that must never load obviously wrong data into gold tables.',
      tip: 'Write the quarantined rows to their own table with the failed rule, so the source team can fix them.'
    },
    {
      id: 'k-010',
      title: 'Add audit columns',
      purpose: 'Track when a row was ingested, from which file and in which batch.',
      difficulty: 'Beginner',
      imports: `import tempfile
from pyspark.sql import functions as F`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/orders.csv"
with open(path, "w") as f:
    f.write("order_id,amount\\n")
    f.write("1,100.0\\n")
    f.write("2,50.0\\n")

raw = spark.read.csv(path, header=True, schema="order_id INT, amount DOUBLE")
audited = (
    raw.withColumn("ingest_time", F.current_timestamp())
    .withColumn("source_file", F.element_at(F.split(F.input_file_name(), "/"), -1))
    .withColumn("batch_id", F.lit("2024-01-15"))
)

audited.printSchema()
audited.select("order_id", "amount", "source_file", "batch_id").show()`,
      input: `orders.csv:
order_id,amount
1,100.0
2,50.0`,
      output: `root
 |-- order_id: integer (nullable = true)
 |-- amount: double (nullable = true)
 |-- ingest_time: timestamp (nullable = false)
 |-- source_file: string (nullable = true)
 |-- batch_id: string (nullable = false)

+--------+------+------------+----------+
|order_id|amount| source_file|  batch_id|
+--------+------+------------+----------+
|       1| 100.0| orders.csv|2024-01-15|
|       2|  50.0| orders.csv|2024-01-15|
+--------+------+------------+----------+`,
      explanation: 'current_timestamp records the ingest time, input_file_name tracks the origin file, and a literal batch id ties rows to one pipeline run.',
      useCase: 'Debugging a bad load: you can trace every row back to its file and batch.',
      tip: 'input_file_name only works when reading from files, not from an existing DataFrame. ingest_time differs on every run.'
    },
    {
      id: 'k-011',
      title: 'Idempotent processing with dynamic overwrite',
      purpose: 'Replaying the same batch twice must not duplicate data.',
      difficulty: 'Advanced',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/orders"

batch = spark.createDataFrame(
    [(1, "2024-01-01", 100.0), (2, "2024-01-01", 50.0)],
    ["order_id", "order_date", "amount"],
)

spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")
for run in range(2):
    batch.write.mode("overwrite").partitionBy("order_date").parquet(path)

result = spark.read.parquet(path)
print("rows after replaying the same batch twice:", result.count())
result.orderBy("order_id").show()
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "static")`,
      input: `one batch with two rows, both on 2024-01-01, written twice`,
      output: `rows after replaying the same batch twice: 2
+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|       1| 100.0|2024-01-01|
|       2|  50.0|2024-01-01|
+--------+------+----------+`,
      explanation: 'Each run overwrites the 2024-01-01 partition instead of appending to it. The second run produces exactly the same table as the first.',
      useCase: 'Retrying a failed job, or backfilling a date you already loaded.',
      tip: 'Idempotency requires that the batch covers the whole partition. Overwriting a partition with a partial batch deletes the missing rows.'
    },
    {
      id: 'k-012',
      title: 'Upsert (merge) without Delta Lake',
      purpose: 'Update matched keys, insert new ones and keep the rest of the target.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `target = spark.createDataFrame(
    [(1, "Ana", 100.0), (2, "Bob", 50.0)], ["id", "name", "amount"]
)
updates = spark.createDataFrame(
    [(2, "Bob", 75.0), (3, "Cara", 200.0)], ["id", "name", "amount"]
)

t = target.alias("t")
u = updates.alias("u")

matched = u.join(t, "id", "inner").select(
    "id", F.col("u.name").alias("name"), F.col("u.amount").alias("amount")
)
inserted = u.join(t, "id", "left_anti").select("id", "name", "amount")
unchanged = t.join(u, "id", "left_anti").select("id", "name", "amount")

result = unchanged.unionByName(matched).unionByName(inserted).orderBy("id")
result.show()`,
      input: `target:
1, Ana, 100.0
2, Bob, 50.0
updates:
2, Bob, 75.0
3, Cara, 200.0`,
      output: `+---+----+------+
| id|name|amount|
+---+----+------+
|  1| Ana| 100.0|
|  2|Bob |  75.0|
|  3|Cara| 200.0|
+---+----+------+`,
      explanation: 'Three branches are combined: unchanged keys, updated keys from the source, and new keys. The union is the classic merge pattern on plain Parquet.',
      useCase: 'Maintaining a dimension table when Delta Lake or Iceberg is not available.',
      tip: 'This rewrites the whole target. On large tables prefer a merge-capable format such as Delta Lake or Iceberg.'
    },
    {
      id: 'k-013',
      title: 'Backfill a single date partition',
      purpose: 'Correct one day of data without touching the other partitions.',
      difficulty: 'Advanced',
      imports: `import tempfile
from pyspark.sql import functions as F`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/events"

history = spark.createDataFrame(
    [
        (1, "2024-01-01", 10.0),
        (2, "2024-01-01", 20.0),
        (3, "2024-01-02", 30.0),
        (4, "2024-01-03", 40.0),
    ],
    ["event_id", "event_date", "amount"],
)
history.write.mode("overwrite").partitionBy("event_date").parquet(path)

corrections = spark.createDataFrame(
    [(2, "2024-01-01", 25.0)], ["event_id", "event_date", "amount"]
)
full_source = history.join(
    corrections.select("event_id"), "event_id", "left_anti"
).unionByName(corrections)

affected_dates = ["2024-01-01"]
rebuild = full_source.filter(F.col("event_date").isin(affected_dates))

spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")
rebuild.write.mode("overwrite").partitionBy("event_date").parquet(path)
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "static")

result = spark.read.parquet(path)
print("rows:", result.count())
result.orderBy("event_date", "event_id").show()`,
      input: `history:
1, 2024-01-01, 10.0
2, 2024-01-01, 20.0
3, 2024-01-02, 30.0
4, 2024-01-03, 40.0
correction: 2, 2024-01-01, 25.0`,
      output: `rows: 4
+--------+------+----------+
|event_id|amount|event_date|
+--------+------+----------+
|       1|  10.0|2024-01-01|
|       2|  25.0|2024-01-01|
|       3|  30.0|2024-01-02|
|       4|  40.0|2024-01-03|
+--------+------+----------+`,
      explanation: 'The corrected row is merged into the full source, then the whole 2024-01-01 partition is rebuilt. Other dates are untouched.',
      useCase: 'A bug in one day of upstream data requires a targeted reprocess.',
      tip: 'Never overwrite a partition with only the corrected rows. Rebuild it from the complete source for that date.'
    },
    {
      id: 'k-014',
      title: 'End-to-end mini pipeline',
      purpose: 'Extract a raw CSV, clean it, load partitioned Parquet and verify the result.',
      difficulty: 'Advanced',
      imports: `import tempfile
from pyspark.sql import functions as F`,
      code: `out_dir = tempfile.mkdtemp()
raw_path = out_dir + "/raw_orders.csv"
curated_path = out_dir + "/curated_orders"

with open(raw_path, "w") as f:
    f.write("order_id,customer_id,amount,status,order_date\\n")
    f.write("1,10,100.0,paid,2024-01-01\\n")
    f.write("2,11,-5.0,paid,2024-01-01\\n")
    f.write("3,10,50.0,cancelled,2024-01-02\\n")
    f.write("4,,75.0,paid,2024-01-02\\n")

raw = spark.read.csv(
    raw_path,
    header=True,
    schema="order_id INT, customer_id INT, amount DOUBLE, status STRING, order_date STRING",
)

clean = (
    raw.filter(F.col("amount") > 0)
    .filter(F.col("customer_id").isNotNull())
    .filter(F.col("status") != "cancelled")
    .withColumn("order_date", F.to_date("order_date"))
    .withColumn("ingest_time", F.current_timestamp())
)

clean.write.mode("overwrite").partitionBy("order_date").parquet(curated_path)

result = spark.read.parquet(curated_path)
print("raw rows:", raw.count())
print("curated rows:", result.count())
result.select("order_id", "customer_id", "amount", "status").orderBy("order_id").show()`,
      input: `raw_orders.csv:
order_id,customer_id,amount,status,order_date
1,10,100.0,paid,2024-01-01
2,11,-5.0,paid,2024-01-01
3,10,50.0,cancelled,2024-01-02
4,,75.0,paid,2024-01-02`,
      output: `raw rows: 4
curated rows: 1
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|       1|         10| 100.0|  paid|
+--------+-----------+------+------+`,
      explanation: 'Extract reads the CSV with a fixed schema, transform drops bad rows, cast the date and adds an audit column, load writes partitioned Parquet. The final read proves what landed.',
      useCase: 'The skeleton of a real bronze-to-silver pipeline.',
      tip: 'Log the rejected rows as well as the accepted ones, otherwise silent data loss goes unnoticed.'
    }
  ]
};
