export default {
  category: 'N',
  name: 'Spark 4.3 & Modern SQL',
  examples: [
    {
      id: 'n-001',
      title: 'Parse JSON into VARIANT and read typed values',
      purpose: 'Parse a JSON string column into Spark VARIANT and extract typed fields with variant_get.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [
    (1, '{"name":"Ada","score":98.5,"address":{"city":"London"},"tags":["math","code"]}'),
    (2, '{"name":"Bob","score":72.0,"address":{"city":"Paris"},"tags":["sales"]}'),
]
df = spark.createDataFrame(data, ["id", "payload"])
v = F.parse_json(F.col("payload"))
result = df.select(
    F.col("id"),
    F.variant_get(v, "$.name", "STRING").alias("name"),
    F.variant_get(v, "$.score", "DOUBLE").alias("score"),
    F.variant_get(v, "$.address.city", "STRING").alias("city"),
    F.variant_get(v, "$.tags[0]", "STRING").alias("first_tag"),
).orderBy("id")
result.show(truncate=False)`,
      input: `id | payload
1  | {"name":"Ada","score":98.5,"address":{"city":"London"},"tags":["math","code"]}
2  | {"name":"Bob","score":72.0,"address":{"city":"Paris"},"tags":["sales"]}`,
      output: `+---+----+-----+------+---------+
|id |name|score|city  |first_tag|
+---+----+-----+------+---------+
|1  |Ada |98.5 |London|math     |
|2  |Bob |72.0 |Paris |sales    |
+---+----+-----+------+---------+`,
      explanation: 'parse_json turns the JSON string into a VARIANT value. variant_get then reads one path (for example $.address.city) and casts it straight to the named SQL type, so the result is a normal typed column.',
      useCase: 'Event payloads and API responses where every record has slightly different fields and you only need a few typed values downstream.',
      tip: 'variant_get returns NULL when the path is missing, but throws if the value exists and cannot be cast to the target type. Pick types that match the real payload.',
    },
    {
      id: 'n-002',
      title: 'Transform VARIANT documents in place',
      purpose: 'Update, insert, delete, append and clean fields inside a VARIANT document with the Spark 4.3 variant_* functions.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [(1, '{"id":1,"status":"new","temp":null,"tags":["spark"],"meta":{"level":1}}')]
df = spark.createDataFrame(data, ["id", "payload"])
v = F.parse_json(F.col("payload"))
v = F.variant_set(v, "$.status", F.lit("ready"))
v = F.variant_insert(v, "$.priority", F.lit(2))
v = F.variant_array_append(v, "$.tags", F.lit("sql"))
v = F.variant_delete(v, "$.meta.level")
v = F.variant_strip_nulls(v)
result = df.select(F.col("id"), F.to_json(v).alias("result"))
result.show(truncate=False)`,
      input: `id | payload
1  | {"id":1,"status":"new","temp":null,"tags":["spark"],"meta":{"level":1}}`,
      output: `+---+-----------------------------------------------------------------------+
|id |result                                                                 |
+---+-----------------------------------------------------------------------+
|1  |{"id":1,"meta":{},"priority":2,"status":"ready","tags":["spark","sql"]}|
+---+-----------------------------------------------------------------------+`,
      explanation: 'Each step returns a new VARIANT. variant_set upserts status, variant_insert adds a new priority field, variant_array_append adds sql to tags, variant_delete removes meta.level, and variant_strip_nulls drops the null temp field. to_json serializes the final document for display.',
      useCase: 'Fixing or enriching semi-structured documents in a pipeline without exploding them into a rigid struct first.',
      tip: 'variant_insert fails if the field already exists; use variant_set when the field may already be present. Object key order in the output JSON is not significant.',
    },
    {
      id: 'n-003',
      title: 'Flatten nested JSON into typed rows with JSON_TABLE',
      purpose: 'Shred a JSON array inside each document into typed relational rows with the SQL-standard JSON_TABLE function.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [
    (1, '{"items":[{"sku":"A1","qty":2},{"sku":"B2","qty":1}]}'),
    (2, '{"items":[{"sku":"C3","qty":5}]}'),
]
df = spark.createDataFrame(data, ["order_id", "doc"])
df.createOrReplaceTempView("n003_docs")
result = spark.sql("""
    SELECT d.order_id, t.sku, t.qty
    FROM n003_docs d,
    LATERAL JSON_TABLE(d.doc, '$.items[*]' COLUMNS (sku STRING PATH '$.sku', qty INT PATH '$.qty')) AS t
    ORDER BY d.order_id, t.sku
""")
result.show(truncate=False)`,
      input: `order_id | doc
1        | {"items":[{"sku":"A1","qty":2},{"sku":"B2","qty":1}]}
2        | {"items":[{"sku":"C3","qty":5}]}`,
      output: `+--------+---+---+
|order_id|sku|qty|
+--------+---+---+
|1       |A1 |2  |
|1       |B2 |1  |
|2       |C3 |5  |
+--------+---+---+`,
      explanation: 'LATERAL JSON_TABLE runs once per row of n003_docs. The path $.items[*] selects each element of the items array as a row, and the COLUMNS clause extracts sku and qty from that element as typed STRING and INT columns.',
      useCase: 'Order documents with a line-items array that must become one flat row per item for billing or inventory.',
      tip: 'Only the flat form of JSON_TABLE is supported in Spark 4.3; nested NESTED PATH columns are not yet supported. Keep the LATERAL keyword when the JSON comes from a column.',
    },
    {
      id: 'n-004',
      title: 'Expand arrays in SQL FROM with ANSI UNNEST',
      purpose: 'Expand an array column into one row per element using the ANSI SQL UNNEST clause in the FROM clause.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [(1, ["a", "b"]), (2, ["c"])]
df = spark.createDataFrame(data, ["id", "tags"])
df.createOrReplaceTempView("n004_products")
result = spark.sql("""
    SELECT id, t.tag
    FROM n004_products,
    LATERAL UNNEST(tags) AS t(tag)
    ORDER BY id, t.tag
""")
result.show(truncate=False)`,
      input: `id | tags
1  | ["a", "b"]
2  | ["c"]`,
      output: `+---+---+
|id |tag|
+---+---+
|1  |a  |
|1  |b  |
|2  |c  |
+---+---+`,
      explanation: 'UNNEST in the FROM clause is the ANSI SQL alternative to explode with LATERAL VIEW. With LATERAL it can reference the tags column of the same row, producing one output row per array element.',
      useCase: 'Turning a tag list stored on each product row into product-tag rows for counting or joining.',
      tip: 'Use WITH ORDINALITY after UNNEST to also get the 1-based position of each element. A plain FROM UNNEST(ARRAY(...)) works too when the array is a literal, not a column.',
    },
    {
      id: 'n-005',
      title: 'Point-in-time matching with SQL ASOF JOIN',
      purpose: 'Match each trade to the latest quote at or before the trade time with Spark 4.3 SQL ASOF JOIN.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `trades = spark.createDataFrame([
    ("t1", "AAPL", "2026-06-29 10:00:05", 100),
    ("t2", "AAPL", "2026-06-29 10:00:11", 200),
    ("t3", "MSFT", "2026-06-29 10:00:12", 50),
    ("t4", "GOOG", "2026-06-29 09:59:59", 30),
], ["trade_id", "symbol", "trade_time", "quantity"])
trades = trades.withColumn("trade_time", F.to_timestamp("trade_time"))
quotes = spark.createDataFrame([
    ("AAPL", "2026-06-29 10:00:00", 180.10),
    ("AAPL", "2026-06-29 10:00:10", 180.20),
    ("MSFT", "2026-06-29 10:00:10", 420.50),
], ["symbol", "quote_time", "bid_price"])
quotes = quotes.withColumn("quote_time", F.to_timestamp("quote_time"))
trades.createOrReplaceTempView("n005_trades")
quotes.createOrReplaceTempView("n005_quotes")
spark.conf.set("spark.sql.join.asofJoin.enabled", "true")
try:
    result = spark.sql("""
        SELECT t.trade_id, t.symbol, t.trade_time, q.bid_price, q.quote_time
        FROM n005_trades t
        LEFT ASOF JOIN n005_quotes q
          MATCH_CONDITION (t.trade_time >= q.quote_time)
          ON t.symbol = q.symbol
        ORDER BY t.trade_time, t.symbol
    """)
    result.show(truncate=False)
finally:
    spark.conf.set("spark.sql.join.asofJoin.enabled", "false")`,
      input: `trades: trade_id, symbol, trade_time, quantity
quotes: symbol, quote_time, bid_price (AAPL 10:00:00 = 180.10, AAPL 10:00:10 = 180.20, MSFT 10:00:10 = 420.50)`,
      output: `+--------+------+-------------------+---------+-------------------+
|trade_id|symbol|trade_time         |bid_price|quote_time         |
+--------+------+-------------------+---------+-------------------+
|t4      |GOOG  |2026-06-29 09:59:59|NULL     |NULL               |
|t1      |AAPL  |2026-06-29 10:00:05|180.1    |2026-06-29 10:00:00|
|t2      |AAPL  |2026-06-29 10:00:11|180.2    |2026-06-29 10:00:10|
|t3      |MSFT  |2026-06-29 10:00:12|420.5    |2026-06-29 10:00:10|
+--------+------+-------------------+---------+-------------------+`,
      explanation: 'MATCH_CONDITION (t.trade_time >= q.quote_time) picks, for each trade, the quote with the largest quote_time that is not after the trade. The ON clause restricts matches to the same symbol. LEFT ASOF JOIN keeps the GOOG trade with NULL price because no GOOG quote exists yet.',
      useCase: 'Price lookup at trade time, exchange rates in force on an invoice date, or the plan a customer had when a ticket was opened, without leaking future rows.',
      tip: 'ASOF JOIN is disabled by default, so set spark.sql.join.asofJoin.enabled=true first (the example restores it to false in the finally block). Only INNER and LEFT forms are supported.',
    },
    {
      id: 'n-006',
      title: 'Convert cumulative counters to deltas with counter_diff',
      purpose: 'Turn a monotonic cumulative counter into per-interval differences over a window, handling resets as NULL.',
      difficulty: 'Intermediate',
      imports: `from datetime import datetime
from pyspark.sql import Window, functions as F`,
      code: `data = [
    ("http_requests", datetime(2026, 1, 1, 0, 0), 100),
    ("http_requests", datetime(2026, 1, 1, 0, 1), 200),
    ("http_requests", datetime(2026, 1, 1, 0, 2), 400),
    ("http_requests", datetime(2026, 1, 1, 0, 3), 50),
    ("http_requests", datetime(2026, 1, 1, 0, 4), 100),
]
df = spark.createDataFrame(data, ["metric", "ts", "counter"])
w = Window.partitionBy("metric").orderBy("ts")
result = df.select(
    "metric", "ts", "counter",
    F.counter_diff("counter").over(w).alias("diff"),
).orderBy("ts")
result.show(truncate=False)`,
      input: `metric        | ts                  | counter
http_requests | 2026-01-01 00:00:00 | 100
http_requests | 2026-01-01 00:01:00 | 200
http_requests | 2026-01-01 00:02:00 | 400
http_requests | 2026-01-01 00:03:00 | 50   (counter reset)
http_requests | 2026-01-01 00:04:00 | 100`,
      output: `+-------------+-------------------+-------+----+
|metric       |ts                 |counter|diff|
+-------------+-------------------+-------+----+
|http_requests|2026-01-01 00:00:00|100    |NULL|
|http_requests|2026-01-01 00:01:00|200    |100 |
|http_requests|2026-01-01 00:02:00|400    |200 |
|http_requests|2026-01-01 00:03:00|50     |NULL|
|http_requests|2026-01-01 00:04:00|100    |50  |
+-------------+-------------------+-------+----+`,
      explanation: 'counter_diff is a window function: partitioned by metric and ordered by time, each diff is the current counter minus the previous one. The first row has no previous value, and the row after the counter drops from 400 to 50 is treated as a reset, so both return NULL.',
      useCase: 'Metrics systems that store cumulative request, byte or event counters and need requests-per-minute deltas.',
      tip: 'Partition by every column that identifies one counter series. A decreasing counter is read as a reset and yields NULL, never a negative delta.',
    },
    {
      id: 'n-007',
      title: 'Fuzzy string matching with jaro_winkler_similarity',
      purpose: 'Score how similar two strings are with the Spark 4.3 jaro_winkler_similarity function, for fuzzy matching.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [("MARTHA", "MARHTA"), ("Ada", "Ada"), ("spark", "sparks")]
df = spark.createDataFrame(data, ["left_s", "right_s"])
result = df.select(
    "left_s",
    "right_s",
    F.jaro_winkler_similarity("left_s", "right_s").alias("sim"),
).orderBy(F.col("sim").desc())
result.show(truncate=False)`,
      input: `left_s | right_s
MARTHA | MARHTA
Ada    | Ada
spark  | sparks`,
      output: `+------+-------+------------------+
|left_s|right_s|sim               |
+------+-------+------------------+
|Ada   |Ada    |1.0               |
|spark |sparks |0.9666666666666667|
|MARTHA|MARHTA |0.9611111111111111|
+------+-------+------------------+`,
      explanation: 'jaro_winkler_similarity returns a double between 0.0 (no similarity) and 1.0 (identical strings). It rewards matching prefixes, which makes it useful for typo-tolerant name matching. Ordering by sim descending puts the exact match first.',
      useCase: 'Matching free-text names or product strings against a reference list when exact equality misses typos and transposed letters.',
      tip: 'Use the score as a ranking or threshold filter together with an exact-key join. It is a similarity score, not a probability.',
    },
    {
      id: 'n-008',
      title: 'Merge arrays per group without duplicates with collect_union',
      purpose: 'Collect the distinct union of array elements across all rows of a group with the Spark 4.3 collect_union aggregate.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [
    ("Engineering", ["spark", "sql"]),
    ("Engineering", ["sql", "python"]),
    ("Sales", ["crm"]),
    ("Sales", ["crm", "excel"]),
]
df = spark.createDataFrame(data, ["department", "tags"])
result = df.groupBy("department").agg(
    F.sort_array(F.collect_union("tags")).alias("all_tags")
).orderBy("department")
result.show(truncate=False)`,
      input: `department  | tags
Engineering | ["spark", "sql"]
Engineering | ["sql", "python"]
Sales       | ["crm"]
Sales       | ["crm", "excel"]`,
      output: `+-----------+--------------------+
|department |all_tags            |
+-----------+--------------------+
|Engineering|[python, spark, sql]|
|Sales      |[crm, excel]        |
+-----------+--------------------+`,
      explanation: 'collect_union gathers the elements of the tags arrays in each group and keeps each distinct element once. sort_array makes the display order deterministic; without it the element order is unspecified.',
      useCase: 'Building the full skill or tag set for a department, customer or product from many per-row arrays.',
      tip: 'collect_union drops NULL elements by default. Its buffer holds only distinct elements, so it stays small even with many input rows per group.',
    },
    {
      id: 'n-009',
      title: 'Combine sibling projections with DataFrame.zip',
      purpose: 'Place two projections derived from the same base DataFrame side by side, row-aligned, with Spark 4.3 DataFrame.zip.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame([(1, 2, 3), (4, 5, 6)], ["a", "b", "c"])
left = df.select("a", (F.col("b") + 10).alias("b_plus"))
right = df.select((F.col("c") * 10).alias("c_x10"))
result = left.zip(right).orderBy("a")
result.show(truncate=False)`,
      input: `a | b | c
1 | 2 | 3
4 | 5 | 6`,
      output: `+---+------+-----+
|a  |b_plus|c_x10|
+---+------+-----+
|1  |12    |30   |
|4  |15    |60   |
+---+------+-----+`,
      explanation: 'zip concatenates the columns of left and right while preserving row alignment, without a join or shuffle. This only works because left and right both derive from the same base DataFrame df through projection-only operations.',
      useCase: 'Building a wide result from several independently computed projections of one source frame, such as feature columns computed in separate branches.',
      tip: 'Both DataFrames must derive from the same base DataFrame with identical non-projection steps below them. Zipping two unrelated DataFrames with the same row count throws an AnalysisException.',
    },
    {
      id: 'n-010',
      title: 'Write a zero-pandas Arrow UDF with pyarrow.compute',
      purpose: 'Upper-case strings with a vectorized Arrow UDF: F.arrow_udf plus pyarrow.compute, no pandas involved.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F, types as T
import pyarrow as pa
import pyarrow.compute as pc`,
      code: `@F.arrow_udf(returnType=T.StringType())
def shout_name(name: pa.Array) -> pa.Array:
    return pc.ascii_upper(name)

df = spark.createDataFrame([(1, "ada"), (2, "bob"), (3, "cara")], ["id", "name"])
result = df.select(
    "id",
    "name",
    shout_name(F.col("name")).alias("loud_name"),
).orderBy("id")
result.show(truncate=False)`,
      input: `id | name
1  | ada
2  | bob
3  | cara`,
      output: `+---+----+---------+
|id |name|loud_name|
+---+----+---------+
|1  |ada |ADA      |
|2  |bob |BOB      |
|3  |cara|CARA     |
+---+----+---------+`,
      explanation: 'The decorator registers shout_name as an Arrow UDF. Spark sends each batch to Python as a pyarrow Array, pc.ascii_upper upper-cases the whole batch in vectorized C++ code, and the returned Array becomes the loud_name column. No pandas DataFrame is created.',
      useCase: 'Custom string or numeric transforms that need Python logic but must stay fast on large batches.',
      tip: 'Always declare returnType. Use pyarrow.Array in the type hints, and prefer a built-in Spark function when one already does the job.',
    },
    {
      id: 'n-011',
      title: 'Query a temp view with parameterized spark.sql',
      purpose: 'Expose a DataFrame with createOrReplaceTempView and query it with injection-safe named parameters via spark.sql args.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import Row`,
      code: `employees = [
    Row(id=1, name="Ada", salary=90000),
    Row(id=2, name="Bob", salary=50000),
    Row(id=3, name="Cara", salary=75000),
]
df = spark.createDataFrame(employees)
df.createOrReplaceTempView("n011_employees")
min_salary = 60000
result = spark.sql(
    "SELECT id, name, salary FROM n011_employees "
    "WHERE salary > :min_salary ORDER BY salary DESC",
    args={"min_salary": min_salary},
)
result.show(truncate=False)`,
      input: `id | name | salary
1  | Ada  | 90000
2  | Bob  | 50000
3  | Cara | 75000`,
      output: `+---+----+------+
|id |name|salary|
+---+----+------+
|1  |Ada |90000 |
|3  |Cara|75000 |
+---+----+------+`,
      explanation: 'createOrReplaceTempView registers the DataFrame as a session-only SQL view, replacing any older view of the same name on reruns. The :min_salary placeholder is bound from args, so the value is passed as a parameter instead of being pasted into the SQL text.',
      useCase: 'Selecting from a DataFrame in SQL inside a job, with thresholds or keys supplied by configuration.',
      tip: 'Never build SQL with f-strings or string concatenation for user values; that is how SQL injection happens. Bind values with args instead.',
    },
    {
      id: 'n-012',
      title: 'Create managed and external tables and compare them',
      purpose: 'Create a managed table with saveAsTable and an external table with an explicit path, check tableType, drop both, and verify the external files remain.',
      difficulty: 'Intermediate',
      imports: `import os
import tempfile`,
      code: `spark.sql("DROP DATABASE IF EXISTS cookbook_n012_db CASCADE")
spark.sql("CREATE DATABASE cookbook_n012_db")
df = spark.createDataFrame([(1, 100), (2, 200)], ["id", "amount"])
df.write.mode("overwrite").saveAsTable("cookbook_n012_db.managed_orders")
external_path = tempfile.mkdtemp()
df.write.mode("overwrite").option("path", external_path).saveAsTable("cookbook_n012_db.external_orders")
print("managed_tableType=" + spark.catalog.getTable("cookbook_n012_db.managed_orders").tableType)
print("external_tableType=" + spark.catalog.getTable("cookbook_n012_db.external_orders").tableType)
print("managed_rows=" + str(spark.table("cookbook_n012_db.managed_orders").count()))
print("external_rows=" + str(spark.table("cookbook_n012_db.external_orders").count()))
spark.sql("DROP TABLE cookbook_n012_db.managed_orders")
spark.sql("DROP TABLE cookbook_n012_db.external_orders")
print("external_files_remain=" + str(any(name.endswith(".parquet") for name in os.listdir(external_path))))
spark.sql("DROP DATABASE IF EXISTS cookbook_n012_db CASCADE")`,
      input: `id | amount
1  | 100
2  | 200
(written to cookbook_n012_db.managed_orders and to a temp external path)`,
      output: `managed_tableType=MANAGED
external_tableType=EXTERNAL
managed_rows=2
external_rows=2
external_files_remain=True`,
      explanation: 'saveAsTable without a path creates a MANAGED table: Spark owns both the metastore entry and the data location. With option path pointing at the temp directory it creates an EXTERNAL table. Dropping the managed table deletes its data; dropping the external table removes only the metastore entry, so the parquet files in external_path remain. The database is dropped with CASCADE at the end so reruns are clean.',
      useCase: 'Deciding who owns table data: managed tables for Spark-owned outputs, external tables when other tools or a lakehouse path must keep the files.',
      tip: 'Dropping an external table never deletes the files. Delete the external path yourself when the data is really gone, otherwise storage silently leaks.',
    },
    {
      id: 'n-013',
      title: 'Unpivot wide columns to tall rows with DataFrame.unpivot',
      purpose: 'Turn wide quarter columns into one row per region-quarter with DataFrame.unpivot.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [("North", 10, 20, 30), ("South", 5, 15, 25)]
df = spark.createDataFrame(data, ["region", "q1", "q2", "q3"])
result = df.unpivot(["region"], ["q1", "q2", "q3"], "quarter", "sales").orderBy("region", "quarter")
result.show(truncate=False)`,
      input: `region | q1 | q2 | q3
North  | 10 | 20 | 30
South  | 5  | 15 | 25`,
      output: `+------+-------+-----+
|region|quarter|sales|
+------+-------+-----+
|North |q1     |10   |
|North |q2     |20   |
|North |q3     |30   |
|South |q1     |5    |
|South |q2     |15   |
|South |q3     |25   |
+------+-------+-----+`,
      explanation: 'unpivot keeps region as the identifier column and stacks q1, q2 and q3 into two new columns: quarter holds the old column name and sales holds its value. This is the reverse of groupBy().pivot().agg().',
      useCase: 'Wide monthly or quarterly report extracts that must become tidy time-series rows before modeling or charting.',
      tip: 'All unpivoted value columns must share a common type. Pass explicit column lists so a stray extra column is not unpivoted by accident.',
    },
    {
      id: 'n-014',
      title: 'Share of group total with an unbounded window',
      purpose: 'Compute each salary as a percentage of its department total using rowsBetween with unboundedPreceding and unboundedFollowing.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import Window, functions as F`,
      code: `data = [
    (1, "Ada", "Engineering", 90000),
    (2, "Bob", "Engineering", 60000),
    (3, "Cara", "Sales", 50000),
    (4, "Dan", "Sales", 50000),
]
df = spark.createDataFrame(data, ["id", "name", "department", "salary"])
w = Window.partitionBy("department").rowsBetween(Window.unboundedPreceding, Window.unboundedFollowing)
dept_total = F.sum("salary").over(w)
result = df.select(
    "id",
    "name",
    "department",
    "salary",
    dept_total.alias("dept_total"),
    F.round(F.col("salary") * 100 / dept_total, 2).alias("share_pct"),
).orderBy("department", F.col("salary").desc(), "id")
result.show(truncate=False)`,
      input: `id | name | department  | salary
1  | Ada  | Engineering | 90000
2  | Bob  | Engineering | 60000
3  | Cara | Sales       | 50000
4  | Dan  | Sales       | 50000`,
      output: `+---+----+-----------+------+----------+---------+
|id |name|department |salary|dept_total|share_pct|
+---+----+-----------+------+----------+---------+
|1  |Ada |Engineering|90000 |150000    |60.0     |
|2  |Bob |Engineering|60000 |150000    |40.0     |
|3  |Cara|Sales      |50000 |100000    |50.0     |
|4  |Dan |Sales      |50000 |100000    |50.0     |
+---+----+-----------+------+----------+---------+`,
      explanation: 'The window spans the whole department partition: unboundedPreceding to unboundedFollowing. sum(salary) over that window is therefore the department total on every row, and salary * 100 / dept_total is each person share of it. Each department percentages add up to 100.',
      useCase: 'KPI dashboards that show a row value and its share of the group total on the same row, without a separate aggregation join.',
      tip: 'For a whole-partition total prefer this unbounded window over a self-join. If you only need the total once, a plain groupBy aggregate is simpler.',
    },
    {
      id: 'n-015',
      title: 'Handle dirty strings under ANSI mode with try_cast and try_to_date',
      purpose: 'Convert dirty numeric and date strings safely under Spark 4 ANSI mode: bad values become NULL instead of raising errors.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [
    (1, "120", "2024-01-15"),
    (2, "not-a-number", "2024-13-40"),
    (3, "45.5", "2024-02-01"),
]
df = spark.createDataFrame(data, ["id", "amount_str", "date_str"])
result = df.select(
    "id",
    F.col("amount_str").try_cast("DOUBLE").alias("amount"),
    F.try_to_date("date_str", "yyyy-MM-dd").alias("d"),
).orderBy("id")
result.show(truncate=False)`,
      input: `id | amount_str   | date_str
1  | 120          | 2024-01-15
2  | not-a-number | 2024-13-40
3  | 45.5         | 2024-02-01`,
      output: `+---+------+----------+
|id |amount|d         |
+---+------+----------+
|1  |120.0 |2024-01-15|
|2  |NULL  |NULL      |
|3  |45.5  |2024-02-01|
+---+------+----------+`,
      explanation: 'Spark 4 runs with ANSI mode on by default, so a plain cast of not-a-number would fail the whole query. try_cast and try_to_date are the forgiving versions: they return NULL for values that cannot be converted, and the bad row stays visible with NULLs instead of killing the job.',
      useCase: 'Landing-zone tables where a few malformed rows must be quarantined later, not crash the pipeline.',
      tip: 'NULL from a try_ cast means conversion failed. Filter or count those NULLs explicitly when you need a data-quality check.',
    },
    {
      id: 'n-016',
      title: 'Work with the Spark 4.3 TIME type and LOCALTIME',
      purpose: 'Store times of day in TIME(p) columns and read the current local time with LOCALTIME(p), with the type enabled for the session.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `spark.conf.set("spark.sql.timeType.enabled", "true")
try:
    df = spark.sql("""
        SELECT CAST(TIME '09:30:15.123456789' AS TIME(9)) AS start_time,
               CAST('08:15:30.55' AS TIME(1)) AS short_time
    """)
    df.show(truncate=False)
    captured = spark.sql("SELECT LOCALTIME(3) AS captured_at")
    print(captured.schema.simpleString())
    print(captured.collect()[0].captured_at is not None)
finally:
    spark.conf.set("spark.sql.timeType.enabled", "false")`,
      input: `TIME literals and strings: '09:30:15.123456789', '08:15:30.55' (session config spark.sql.timeType.enabled=true)`,
      output: `+------------------+----------+
|start_time        |short_time|
+------------------+----------+
|09:30:15.123456789|08:15:30.5|
+------------------+----------+

struct<captured_at:time(3)>
True`,
      explanation: 'TIME(p) stores a time of day with p fractional-second digits, up to 9 (nanoseconds) in Spark 4.3. Casting to a lower precision truncates instead of rounding, so .55 at TIME(1) becomes .5. LOCALTIME(3) returns the current local time at millisecond precision; the example prints its schema and checks it is not NULL instead of printing a value that changes every run. The config is restored to false in the finally block.',
      useCase: 'Schedules, opening hours and durations within a day that must not carry a date or a time zone.',
      tip: 'The TIME type is disabled by default behind spark.sql.timeType.enabled. LOCALTIME has no time zone; use current_time semantics only when wall-clock local time is what you mean.',
    },
    {
      id: 'n-017',
      title: 'Enable Project Feather small-data execution',
      purpose: 'Turn on Spark 4.3 single-task execution (Project Feather) for small-data queries and restore the setting afterwards.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `spark.conf.set("spark.sql.optimizer.singleTaskExecution.enabled", "true")
try:
    df = spark.createDataFrame([(1, "Ada", 100), (2, "Bob", 200)], ["id", "name", "amount"])
    print("singleTaskExecution=" + spark.conf.get("spark.sql.optimizer.singleTaskExecution.enabled"))
    df.agg(F.sum("amount").alias("total")).show()
finally:
    spark.conf.set("spark.sql.optimizer.singleTaskExecution.enabled", "false")`,
      input: `id | name | amount
1  | Ada  | 100
2  | Bob  | 200`,
      output: `singleTaskExecution=true
+-----+
|total|
+-----+
|  300|
+-----+`,
      explanation: 'Project Feather reduces the fixed execution overhead of small queries, for example on a laptop, by letting eligible small-data work run shuffle-free in a single task. The example enables spark.sql.optimizer.singleTaskExecution, prints the active setting, runs a tiny aggregation, then restores the setting to false.',
      useCase: 'Interactive notebooks and local development where every small query otherwise pays full distributed scheduling overhead.',
      tip: 'This is an opt-in knob for small data. Leave it off for large shuffle-heavy production jobs, and always restore session configs you change.',
    },
    {
      id: 'n-018',
      title: 'Normalize, split, index and test array membership',
      purpose: 'Clean a name with initcap, split it into an array, take element [1], and check membership with array_contains.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `data = [(1, "ada spark engineer"), (2, "bob sales manager")]
df = spark.createDataFrame(data, ["id", "raw_text"])
normalized = F.initcap(F.col("raw_text"))
parts = F.split(normalized, " ")
result = df.select(
    "id",
    normalized.alias("normalized_name"),
    parts[1].alias("second_word"),
    F.array_contains(parts, "Spark").alias("has_spark"),
).orderBy("id")
result.show(truncate=False)`,
      input: `id | raw_text
1  | ada spark engineer
2  | bob sales manager`,
      output: `+---+------------------+-----------+---------+
|id |normalized_name   |second_word|has_spark|
+---+------------------+-----------+---------+
|1  |Ada Spark Engineer|Spark      |true     |
|2  |Bob Sales Manager |Sales      |false    |
+---+------------------+-----------+---------+`,
      explanation: 'initcap capitalizes the first letter of each word, split turns the normalized text into an array of tokens, parts[1] picks the second token (PySpark indexing is 0-based here, so [1] is the second word), and array_contains checks whether Spark is one of the tokens.',
      useCase: 'Splitting normalized names or skill lists and testing for a specific token without string-search false positives.',
      tip: 'array_contains checks whole elements, unlike contains() on a string which matches substrings. Guard the index if some rows have fewer tokens than expected.',
    },
  ],
};
