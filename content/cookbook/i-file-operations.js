export default {
  category: 'I',
  name: 'File Operations',
  examples: [
    {
      id: 'i-001',
      title: 'Read a CSV file with header and inferred schema',
      purpose: 'Load a CSV file and let Spark guess the column names and data types.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/employees.csv"

with open(path, "w") as f:
    f.write("id,name,department,salary\\n")
    f.write("1,Ana,Engineering,120000\\n")
    f.write("2,Bob,Sales,95000\\n")
    f.write("3,Cara,Marketing,87000\\n")

df = spark.read.csv(path, header=True, inferSchema=True)
df.show()
df.printSchema()`,
      input: `employees.csv:
id,name,department,salary
1,Ana,Engineering,120000
2,Bob,Sales,95000
3,Cara,Marketing,87000`,
      output: `+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ana|Engineering|120000|
|  2| Bob|      Sales| 95000|
|  3|Cara|  Marketing| 87000|
+---+----+-----------+------+

root
 |-- id: integer (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: integer (nullable = true)`,
      explanation: 'header=True uses the first line as column names. inferSchema=True reads the file once more to guess types, so id and salary become integers instead of strings.',
      useCase: 'Exploring a new data dump before you decide on a real schema.',
      tip: 'inferSchema triggers an extra pass over the data. On large files, provide an explicit schema instead.'
    },
    {
      id: 'i-002',
      title: 'Read CSV with an explicit schema',
      purpose: 'Control column names, types and nullability instead of relying on inference.',
      difficulty: 'Intermediate',
      imports: `import tempfile
from pyspark.sql.types import StructType, StructField, IntegerType, StringType, LongType`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/employees.csv"

with open(path, "w") as f:
    f.write("id,name,department,salary\\n")
    f.write("1,Ana,Engineering,120000\\n")
    f.write("2,Bob,Sales,95000\\n")

schema = StructType([
    StructField("id", IntegerType(), False),
    StructField("name", StringType(), False),
    StructField("department", StringType(), True),
    StructField("salary", LongType(), True),
])

df = spark.read.csv(path, header=True, schema=schema)
df.show()
df.printSchema()`,
      input: `employees.csv:
id,name,department,salary
1,Ana,Engineering,120000
2,Bob,Sales,95000`,
      output: `+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ana|Engineering|120000|
|  2| Bob|      Sales| 95000|
+---+----+-----------+------+

root
 |-- id: integer (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: long (nullable = true)`,
      explanation: 'An explicit StructType is applied directly to the file, so no extra pass is needed and the types are exactly what you declared. CSV parsing can always fail, so the reader marks every field nullable.',
      useCase: 'Production ingestion where the file format must not silently change the table schema.',
      tip: 'A wrong explicit type does not fail at read time; bad values become null. Validate the data after loading.'
    },
    {
      id: 'i-003',
      title: 'Read a JSON lines file',
      purpose: 'Load newline-delimited JSON records and let Spark infer the nested schema.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/events.jsonl"

with open(path, "w") as f:
    print('{"event_id": 1, "user_id": 10, "event_type": "click"}', file=f)
    print('{"event_id": 2, "user_id": 10, "event_type": "view"}', file=f)
    print('{"event_id": 3, "user_id": 11, "event_type": "buy"}', file=f)

df = spark.read.json(path)
df.show()
df.printSchema()`,
      input: `events.jsonl (one JSON object per line):
{"event_id": 1, "user_id": 10, "event_type": "click"}
{"event_id": 2, "user_id": 10, "event_type": "view"}
{"event_id": 3, "user_id": 11, "event_type": "buy"}`,
      output: `+--------+----------+-------+
|event_id|event_type|user_id|
+--------+----------+-------+
|       1|     click|     10|
|       2|      view|     10|
|       3|       buy|     11|
+--------+----------+-------+

root
 |-- event_id: long (nullable = true)
 |-- event_type: string (nullable = true)
 |-- user_id: long (nullable = true)`,
      explanation: 'spark.read.json reads one JSON object per line and infers fields from all records. Spark orders inferred fields alphabetically.',
      useCase: 'Ingesting application logs or event streams that land as JSON lines.',
      tip: 'A single malformed line can shift the inferred schema. Pass an explicit schema in production.'
    },
    {
      id: 'i-004',
      title: 'Write and read Parquet',
      purpose: 'Store a DataFrame in Parquet and load it back with its schema preserved.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/employees.parquet"

data = [
    (1, "Ana", "Engineering", 120000),
    (2, "Bob", "Sales", 95000),
    (3, "Cara", "Marketing", 87000),
]
df = spark.createDataFrame(data, ["id", "name", "department", "salary"])
df.write.mode("overwrite").parquet(path)

loaded = spark.read.parquet(path)
loaded.orderBy("id").show()
loaded.printSchema()`,
      input: `In-memory rows (id, name, department, salary):
1, Ana, Engineering, 120000
2, Bob, Sales, 95000
3, Cara, Marketing, 87000`,
      output: `+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ana|Engineering|120000|
|  2| Bob|      Sales| 95000|
|  3|Cara|  Marketing| 87000|
+---+----+-----------+------+

root
 |-- id: long (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: long (nullable = true)`,
      explanation: 'Parquet stores the data plus its schema, so the read needs no options and no inference. Types and column names come back exactly as written.',
      useCase: 'The default storage format for data lakes and intermediate pipeline stages.',
      tip: 'Parquet is columnar and compressed, so it is much faster to scan than CSV for analytics. Prefer it for anything you will read more than once.'
    },
    {
      id: 'i-005',
      title: 'Read multiple CSV files at once',
      purpose: 'Treat a folder of matching files as one DataFrame using a glob pattern.',
      difficulty: 'Intermediate',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
for part in [1, 2]:
    path = out_dir + "/employees_" + str(part) + ".csv"
    with open(path, "w") as f:
        f.write("id,name,salary\\n")
        f.write(str(part * 10) + ",Ana," + str(100 * part) + "\\n")
        f.write(str(part * 10 + 1) + ",Bob," + str(200 * part) + "\\n")

df = spark.read.csv(out_dir + "/*.csv", header=True, inferSchema=True)
print("rows:", df.count())
df.orderBy("id").show()`,
      input: `employees_1.csv:
id,name,salary
10,Ana,100
11,Bob,200

employees_2.csv:
id,name,salary
20,Ana,200
21,Bob,400`,
      output: `rows: 4
+---+----+------+
| id|name|salary|
+---+----+------+
| 10| Ana|   100|
| 11| Bob|   200|
| 20| Ana|   200|
| 21| Bob|   400|
+---+----+------+`,
      explanation: 'The glob *.csv matches every CSV file in the folder, and Spark unions them into one DataFrame. Each file with a header is handled correctly.',
      useCase: 'Loading a directory of daily export files as a single table.',
      tip: 'You can also pass a list of paths: spark.read.csv([path1, path2], ...). Make sure every file has the same columns.'
    },
    {
      id: 'i-006',
      title: 'Write modes: append vs overwrite',
      purpose: 'See what append and overwrite do to data that already exists at a path.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/people"

first = spark.createDataFrame([(1, "Ana"), (2, "Bob")], ["id", "name"])
first.write.mode("overwrite").parquet(path)

second = spark.createDataFrame([(3, "Cara")], ["id", "name"])
second.write.mode("append").parquet(path)
print("after append:")
spark.read.parquet(path).orderBy("id").show()

second.write.mode("overwrite").parquet(path)
print("after overwrite:")
spark.read.parquet(path).show()`,
      input: `first batch: (1, Ana), (2, Bob)
second batch: (3, Cara)`,
      output: `after append:
+---+----+
| id|name|
+---+----+
|  1| Ana|
|  2| Bob|
|  3|Cara|
+---+----+

after overwrite:
+---+----+
| id|name|
+---+----+
|  3|Cara|
+---+----+`,
      explanation: 'append adds the new files next to the old ones. overwrite deletes the existing data at the path and writes only the new batch.',
      useCase: 'append for daily loads, overwrite for rebuilding a curated table.',
      tip: 'The default mode is errorifexists, which fails if the path already exists. Be explicit about the mode every time.'
    },
    {
      id: 'i-007',
      title: 'Write a partitioned table with partitionBy',
      purpose: 'Split output into folders per column value so later reads can skip data.',
      difficulty: 'Intermediate',
      imports: `import os
import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/sales"

data = [
    ("2024-01-01", "North", 100),
    ("2024-01-02", "North", 150),
    ("2024-01-01", "South", 200),
]
df = spark.createDataFrame(data, ["sale_date", "region", "amount"])
df.write.mode("overwrite").partitionBy("region").parquet(path)

dirs = [n for n in sorted(os.listdir(path)) if not n.startswith("_") and not n.startswith(".")]
print(dirs)
loaded = spark.read.parquet(path)
loaded.orderBy("sale_date", "region").show()
`,
      input: `sales rows (sale_date, region, amount):
2024-01-01, North, 100
2024-01-02, North, 150
2024-01-01, South, 200`,
      output: `['region=North', 'region=South']
+----------+------+------+
| sale_date|amount|region|
+----------+------+------+
|2024-01-01|   100| North|
|2024-01-01|   200| South|
|2024-01-02|   150| North|
+----------+------+------+`,
      explanation: 'partitionBy writes one directory per region value, named region=North and region=South. The partition column is still returned when you read the table, but Spark moves it to the end of the schema.',
      useCase: 'Tables filtered by date or region, where queries touch only a few partitions.',
      tip: 'Partition on low-cardinality columns such as date or region. One partition per user id creates millions of tiny files.'
    },
    {
      id: 'i-008',
      title: 'Control compression when writing',
      purpose: 'Choose gzip for CSV output and see the default Parquet compression.',
      difficulty: 'Intermediate',
      imports: `import os
import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
df = spark.createDataFrame([(1, "Ana"), (2, "Bob")], ["id", "name"])

csv_path = out_dir + "/csv_gzip"
df.coalesce(1).write.mode("overwrite").option("compression", "gzip").csv(csv_path)

parquet_path = out_dir + "/parquet_snappy"
df.coalesce(1).write.mode("overwrite").option("compression", "snappy").parquet(parquet_path)

csv_files = [n for n in os.listdir(csv_path) if n.startswith("part")]
parquet_files = [n for n in os.listdir(parquet_path) if n.startswith("part")]
print("csv file endings:", [n.split(".")[-1] for n in csv_files])
print("parquet file endings:", [n.split(".")[-1] for n in parquet_files])
print("rows read back:", spark.read.csv(csv_path, schema="id INT, name STRING").count())`,
      input: `In-memory rows: (1, Ana), (2, Bob)`,
      output: `csv file endings: ['gz']
parquet file endings: ['parquet']
rows read back: 2`,
      explanation: 'For CSV, compression changes the file extension to .gz. For Parquet the compression happens inside the file, so the extension stays .parquet.',
      useCase: 'Shrinking files before moving them between storage systems.',
      tip: 'gzip is not splittable, so one huge gzip file is read by only one task. Parquet with snappy or zstd is the better default.'
    },
    {
      id: 'i-009',
      title: 'Append a daily batch to a partitioned table',
      purpose: 'Keep history by appending each new day into its own partition.',
      difficulty: 'Beginner',
      imports: `import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/orders"

day1 = spark.createDataFrame(
    [(1, "2024-01-01", 100.0), (2, "2024-01-01", 50.0)],
    ["order_id", "order_date", "amount"],
)
day1.write.mode("overwrite").partitionBy("order_date").parquet(path)

day2 = spark.createDataFrame(
    [(3, "2024-01-02", 70.0)],
    ["order_id", "order_date", "amount"],
)
day2.write.mode("append").partitionBy("order_date").parquet(path)

result = spark.read.parquet(path)
print("total rows:", result.count())
result.orderBy("order_id").show()`,
      input: `day1: (1, 2024-01-01, 100.0), (2, 2024-01-01, 50.0)
day2: (3, 2024-01-02, 70.0)`,
      output: `total rows: 3
+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|       1| 100.0|2024-01-01|
|       2|  50.0|2024-01-01|
|       3|  70.0|2024-01-02|
+--------+------+----------+`,
      explanation: 'The first write creates the table, and each later append adds a new partition directory. Old partitions stay untouched.',
      useCase: 'Daily ETL where each run lands one more date partition.',
      tip: 'Appending the same batch twice duplicates the data. Make the load idempotent by overwriting the partition instead.'
    },
    {
      id: 'i-010',
      title: 'Overwrite only the touched partitions',
      purpose: 'Replace corrected partitions without deleting the rest of the table.',
      difficulty: 'Advanced',
      imports: `import tempfile`,
      code: `spark.conf.set("spark.sql.sources.partitionOverwriteMode", "dynamic")
out_dir = tempfile.mkdtemp()
path = out_dir + "/orders"

first = spark.createDataFrame(
    [(1, "2024-01-01", 100.0), (2, "2024-01-01", 50.0), (3, "2024-01-02", 70.0)],
    ["order_id", "order_date", "amount"],
)
first.write.mode("overwrite").partitionBy("order_date").parquet(path)

corrected = spark.createDataFrame(
    [(3, "2024-01-02", 75.0), (4, "2024-01-02", 20.0)],
    ["order_id", "order_date", "amount"],
)
corrected.write.mode("overwrite").partitionBy("order_date").parquet(path)

spark.read.parquet(path).orderBy("order_id").show()
spark.conf.set("spark.sql.sources.partitionOverwriteMode", "static")`,
      input: `initial rows:
(1, 2024-01-01, 100.0)
(2, 2024-01-01, 50.0)
(3, 2024-01-02, 70.0)
corrected batch (2024-01-02 only):
(3, 2024-01-02, 75.0)
(4, 2024-01-02, 20.0)`,
      output: `+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|       1| 100.0|2024-01-01|
|       2|  50.0|2024-01-01|
|       3|  75.0|2024-01-02|
|       4|  20.0|2024-01-02|
+--------+------+----------+`,
      explanation: 'With dynamic partition overwrite, only the 2024-01-02 partition is replaced. The 2024-01-01 partition keeps its rows.',
      useCase: 'Reprocessing one bad day of data without a full refresh.',
      tip: 'With the default static mode, the same write would delete every partition in the table. Set the mode explicitly and restore it afterwards.'
    },
    {
      id: 'i-011',
      title: 'Read options: separator, null marker and date format',
      purpose: 'Parse a non-standard CSV using sep, nullValue and dateFormat.',
      difficulty: 'Intermediate',
      imports: `import tempfile
from pyspark.sql.types import StructType, StructField, IntegerType, StringType, DateType`,
      code: `out_dir = tempfile.mkdtemp()
path = out_dir + "/signups.csv"

with open(path, "w") as f:
    f.write("id;name;signup_date\\n")
    f.write("1;Ana;15/01/2024\\n")
    f.write("2;Bob;NA\\n")

schema = StructType([
    StructField("id", IntegerType(), True),
    StructField("name", StringType(), True),
    StructField("signup_date", DateType(), True),
])

df = spark.read.csv(
    path,
    sep=";",
    header=True,
    schema=schema,
    nullValue="NA",
    dateFormat="dd/MM/yyyy",
)
df.show()
df.printSchema()`,
      input: `signups.csv:
id;name;signup_date
1;Ana;15/01/2024
2;Bob;NA`,
      output: `+---+----+-----------+
| id|name|signup_date|
+---+----+-----------+
|  1| Ana| 2024-01-15|
|  2| Bob|       NULL|
+---+----+-----------+

root
 |-- id: integer (nullable = true)
 |-- name: string (nullable = true)
 |-- signup_date: date (nullable = true)`,
      explanation: 'sep tells Spark the delimiter is a semicolon. nullValue turns NA into null, and dateFormat explains how to parse the date text.',
      useCase: 'Loading exports from systems that use European date formats and custom delimiters.',
      tip: 'These options only apply to the matching column types. A dateFormat on a string column does nothing.'
    },
    {
      id: 'i-012',
      title: 'Compact many small files',
      purpose: 'Read a folder of tiny files and rewrite it with far fewer partitions.',
      difficulty: 'Advanced',
      imports: `import os
import tempfile`,
      code: `out_dir = tempfile.mkdtemp()
src = out_dir + "/many"
os.makedirs(src)

for i in range(1, 21):
    with open(src + "/part_" + str(i) + ".csv", "w") as f:
        f.write("id,label\\n")
        f.write(str(i) + ",row" + str(i) + "\\n")

raw = spark.read.csv(src, header=True, inferSchema=True)
print("input files:", len(raw.inputFiles()))

raw.coalesce(1).write.mode("overwrite").parquet(out_dir + "/compact")
out_files = [n for n in os.listdir(out_dir + "/compact") if n.endswith(".parquet")]
print("output files:", len(out_files))
print("rows:", spark.read.parquet(out_dir + "/compact").count())`,
      input: `20 tiny CSV files, each with a header and one row:
part_1.csv: id,label / 1,row1
...
part_20.csv: id,label / 20,row20`,
      output: `input files: 20
output files: 1
rows: 20`,
      explanation: 'Each tiny file is one row. Reading 20 of them costs 20 file opens, and the scan packs them into very few partitions because they are far smaller than the 128 MB partition target. coalesce(1) then rewrites everything as one compact Parquet file.',
      useCase: 'Cleaning up a table that accumulated thousands of small files from streaming or daily appends.',
      tip: 'coalesce avoids a shuffle, but never coalesce a large dataset to 1. Pick a target that gives files of roughly 128-512 MB.'
    }
  ]
};
