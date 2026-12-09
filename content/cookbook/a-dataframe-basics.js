export default {
  category: 'A',
  name: 'DataFrame Basics',
  examples: [
    {
      id: 'a-001',
      title: 'Create a DataFrame from a list of Rows',
      purpose: 'Build your first DataFrame from Python data using Row objects.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import Row`,
      code: `employees = [
    Row(id=1, name='Alice', department='Engineering', salary=85000),
    Row(id=2, name='Bob', department='Sales', salary=62000),
    Row(id=3, name='Cara', department='HR', salary=45000),
]

df = spark.createDataFrame(employees)
df.show()
df.printSchema()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | HR          | 45000`,
      output: `+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
|  3| Cara|         HR| 45000|
+---+-----+-----------+------+

root
 |-- id: long (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: long (nullable = true)`,
      explanation:
        'createDataFrame turns a local Python collection into a distributed DataFrame. When you pass Row objects, the field names become column names automatically.',
      useCase:
        'Prototyping a transformation on a small hand-made dataset before running it on real data.',
      tip: 'Never createDataFrame with millions of rows: the data must fit in the driver memory first. Read large data from files instead.',
    },
    {
      id: 'a-002',
      title: 'Create a DataFrame with an explicit schema',
      purpose: 'Control column names, types and nullability with StructType and StructField.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import types as T`,
      code: `schema = T.StructType([
    T.StructField('id', T.IntegerType(), False),
    T.StructField('name', T.StringType(), True),
    T.StructField('department', T.StringType(), True),
    T.StructField('salary', T.IntegerType(), True),
])

data = [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)]
df = spark.createDataFrame(data, schema=schema)
df.printSchema()
df.show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `root
 |-- id: integer (nullable = false)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: integer (nullable = true)

+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
+---+-----+-----------+------+`,
      explanation:
        'StructType is a list of StructField objects. Each field sets a name, a data type and whether nulls are allowed.',
      useCase:
        'Declaring the expected contract of an incoming file so bad data fails early instead of silently changing types.',
      tip: "Without a schema, createDataFrame infers types (Python int becomes bigint). Explicit schemas are faster and safer for real data.",
    },
    {
      id: 'a-003',
      title: 'Read a CSV file with header and schema inference',
      purpose: 'Write a DataFrame to CSV, then read it back with column names and types.',
      difficulty: 'Intermediate',
      imports: `import tempfile`,
      code: `path = tempfile.mkdtemp()

employees = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)
employees.write.mode('overwrite').option('header', True).csv(path + '/employees.csv')

df = spark.read.option('header', True).option('inferSchema', True).csv(path + '/employees.csv')
df.printSchema()
df.show()`,
      input: `id,name,department,salary
1,Alice,Engineering,85000
2,Bob,Sales,62000`,
      output: `root
 |-- id: integer (nullable = true)
 |-- name: string (nullable = true)
 |-- department: string (nullable = true)
 |-- salary: integer (nullable = true)

+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
+---+-----+-----------+------+`,
      explanation:
        'spark.read.csv returns a DataFrame. header=True uses the first line as column names and inferSchema=True guesses the types by scanning the data.',
      useCase:
        'Loading a small reference CSV such as a department list or a lookup table.',
      tip: 'inferSchema reads the file twice. In production pass an explicit schema with .schema(...) for speed and stable types.',
    },
    {
      id: 'a-004',
      title: 'Read a JSON file',
      purpose: 'Write records as JSON lines and read them back with spark.read.json.',
      difficulty: 'Intermediate',
      imports: `import tempfile`,
      code: `path = tempfile.mkdtemp()

employees = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)
employees.write.mode('overwrite').json(path + '/employees.json')

df = spark.read.json(path + '/employees.json')
df.printSchema()
df.show()`,
      input: `{"id": 1, "name": "Alice", "department": "Engineering", "salary": 85000}
{"id": 2, "name": "Bob", "department": "Sales", "salary": 62000}`,
      output: `root
 |-- department: string (nullable = true)
 |-- id: long (nullable = true)
 |-- name: string (nullable = true)
 |-- salary: long (nullable = true)

+-----------+---+-----+------+
| department| id| name|salary|
+-----------+---+-----+------+
|Engineering|  1|Alice| 85000|
|      Sales|  2|  Bob| 62000|
+-----------+---+-----+------+`,
      explanation:
        'spark.read.json reads one JSON object per line and infers the schema from the records. Nested objects become nested struct columns.',
      useCase:
        'Ingesting API responses or event logs that arrive as newline-delimited JSON.',
      tip: 'JSON lines must be one object per line. A pretty-printed multi-line JSON file must be read with .option("multiLine", True).',
    },
    {
      id: 'a-005',
      title: 'Select columns',
      purpose: 'Keep only the columns you need with select.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)

df.select('id', 'name').show()
df.select(F.col('name'), F.col('salary')).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `+---+-----+
| id| name|
+---+-----+
|  1|Alice|
|  2|  Bob|
+---+-----+

+-----+------+
| name|salary|
+-----+------+
|Alice| 85000|
|  Bob| 62000|
+-----+------+`,
      explanation:
        'select returns a new DataFrame with only the listed columns, in the order you list them. It accepts column names or Column objects.',
      useCase:
        'Dropping sensitive or unused columns before writing a table or feeding a model.',
      tip: 'select is a narrow transformation: it does not shuffle data and it is not executed until you call an action like show().',
    },
    {
      id: 'a-006',
      title: 'Select with SQL expressions',
      purpose: 'Use selectExpr to combine selection with SQL expressions and aliases.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)

result = df.selectExpr(
    'id',
    'name as employee',
    'salary / 1000 as salary_k',
    'upper(department) as department',
)
result.orderBy(F.col('id')).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `+---+--------+--------+-----------+
| id|employee|salary_k| department|
+---+--------+--------+-----------+
|  1|   Alice|    85.0|ENGINEERING|
|  2|     Bob|    62.0|      SALES|
+---+--------+--------+-----------+`,
      explanation:
        'selectExpr takes SQL expression strings instead of Column objects. You can rename with as and call any Spark SQL function.',
      useCase:
        'Quick ad-hoc projections where SQL is shorter than chaining withColumn and alias calls.',
      tip: 'Integer division in Spark SQL returns a double: 85000 / 1000 is 85.0, not 85. Use cast to int if you need an integer.',
    },
    {
      id: 'a-007',
      title: 'Filter rows',
      purpose: 'Keep rows that match a condition with filter.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000), (3, 'Cara', 'HR', 45000)],
    ['id', 'name', 'department', 'salary'],
)

df.filter(F.col('salary') > 60000).show()
df.filter("department = 'Sales'").show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | HR          | 45000`,
      output: `+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
+---+-----+-----------+------+

+---+----+----------+------+
| id|name|department|salary|
+---+----+----------+------+
|  2| Bob|     Sales| 62000|
+---+----+----------+------+`,
      explanation:
        'filter keeps rows where the condition is true. You can pass a Column expression or a SQL condition string.',
      useCase:
        'Dropping test accounts, cancelled orders or out-of-range values before aggregation.',
      tip: 'Use == for equality in Column expressions, not =. A single = only works inside a SQL string.',
    },
    {
      id: 'a-008',
      title: 'Filter with multiple conditions using where',
      purpose: 'Combine conditions with AND, OR and parentheses.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000), (3, 'Cara', 'HR', 45000)],
    ['id', 'name', 'department', 'salary'],
)

df.where((F.col('department') == 'Sales') | (F.col('salary') >= 80000)).show()
df.where((F.col('salary') > 40000) & (F.col('salary') < 70000)).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | HR          | 45000`,
      output: `+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
+---+-----+-----------+------+

+---+----+----------+------+
| id|name|department|salary|
+---+----+----------+------+
|  2| Bob|     Sales| 62000|
|  3|Cara|        HR| 45000|
+---+----+----------+------+`,
      explanation:
        'where is an alias for filter. Combine conditions with & (and), | (or) and ~ (not), and wrap each condition in parentheses.',
      useCase:
        'Selecting orders in a date range from a specific region in an ETL job.',
      tip: 'Without parentheses, & and | follow Python operator precedence and can silently change the meaning of your filter.',
    },
    {
      id: 'a-009',
      title: 'Add columns with withColumn',
      purpose: 'Create derived columns from existing ones.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000), (3, 'Cara', 'HR', 45000)],
    ['id', 'name', 'department', 'salary'],
)

result = (
    df.withColumn('bonus', F.round(F.col('salary') * 0.1, 2))
      .withColumn('band', F.when(F.col('salary') >= 70000, 'high').otherwise('standard'))
)
result.show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | HR          | 45000`,
      output: `+---+-----+-----------+------+------+--------+
| id| name| department|salary| bonus|    band|
+---+-----+-----------+------+------+--------+
|  1|Alice|Engineering| 85000|8500.0|    high|
|  2|  Bob|      Sales| 62000|6200.0|standard|
|  3| Cara|         HR| 45000|4500.0|standard|
+---+-----+-----------+------+------+--------+`,
      explanation:
        'withColumn returns a new DataFrame with one column added or replaced. Chain calls to build several columns step by step.',
      useCase:
        'Enriching raw records with computed fields such as tax, bonus or a category band.',
      tip: 'Each withColumn creates a new projection. For many columns, one select with several expressions is cheaper.',
    },
    {
      id: 'a-010',
      title: 'Drop columns',
      purpose: 'Remove columns you no longer need.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000, 'Berlin'), (2, 'Bob', 'Sales', 62000, 'Paris')],
    ['id', 'name', 'department', 'salary', 'city'],
)

df.drop('city', 'salary').orderBy(F.col('department')).show()
print('remaining columns:', df.drop('city').columns)`,
      input: `id | name  | department  | salary | city
1  | Alice | Engineering | 85000  | Berlin
2  | Bob   | Sales       | 62000  | Paris`,
      output: `+---+-----+-----------+
| id| name| department|
+---+-----+-----------+
|  1|Alice|Engineering|
|  2|  Bob|      Sales|
+---+-----+-----------+

remaining columns: ['id', 'name', 'department', 'salary']`,
      explanation:
        'drop removes the named columns and returns a new DataFrame. Passing a column that does not exist is ignored.',
      useCase:
        'Removing temporary helper columns and PII fields before persisting a table.',
      tip: 'drop is cheap: it only changes the logical plan. It never touches the stored data.',
    },
    {
      id: 'a-011',
      title: 'Get distinct rows',
      purpose: 'Remove exact duplicate rows with distinct.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR'), (1, 'Alice', 'HR'), (2, 'Bob', 'Sales'), (3, 'Cara', 'HR')],
    ['id', 'name', 'department'],
)

print('rows before:', df.count())
print('rows after:', df.distinct().count())
df.distinct().orderBy(F.col('id')).show()`,
      input: `id | name  | department
1  | Alice | HR
1  | Alice | HR
2  | Bob   | Sales
3  | Cara  | HR`,
      output: `rows before: 4
rows after: 3
+---+-----+----------+
| id| name|department|
+---+-----+----------+
|  1|Alice|        HR|
|  2|  Bob|     Sales|
|  3| Cara|        HR|
+---+-----+----------+`,
      explanation:
        'distinct compares every column of each row and keeps one copy of each unique combination. It triggers a shuffle because duplicates can live in different partitions.',
      useCase:
        'Cleaning a raw feed where the same record was delivered twice.',
      tip: 'distinct on a wide DataFrame with many columns rarely removes anything. Use dropDuplicates([...]) on the real business key instead.',
    },
    {
      id: 'a-012',
      title: 'Remove duplicates on chosen columns',
      purpose: 'Deduplicate by a key instead of the whole row with dropDuplicates.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `orders = spark.createDataFrame(
    [(101, 1, 250.0, 'completed'), (102, 1, 80.0, 'completed'), (103, 2, 500.0, 'pending')],
    ['order_id', 'customer_id', 'amount', 'status'],
)

orders.dropDuplicates(['customer_id']).orderBy(F.col('customer_id')).show()
print('unique customers:', orders.dropDuplicates(['customer_id']).count())`,
      input: `order_id | customer_id | amount | status
101      | 1           | 250.0  | completed
102      | 1           | 80.0   | completed
103      | 2           | 500.0  | pending`,
      output: `+--------+-----------+------+---------+
|order_id|customer_id|amount|   status|
+--------+-----------+------+---------+
|     101|          1| 250.0|completed|
|     103|          2| 500.0|  pending|
+--------+-----------+------+---------+

unique customers: 2`,
      explanation:
        'dropDuplicates with a column list keeps one arbitrary row per key combination. Without arguments it behaves like distinct.',
      useCase:
        'Keeping one row per customer before joining, when any row of the customer is acceptable.',
      tip: 'The kept row is not guaranteed. To keep the latest record, use row_number() over a Window ordered by a timestamp.',
    },
    {
      id: 'a-013',
      title: 'Sort rows with orderBy',
      purpose: 'Sort by one or more columns, ascending or descending.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000), (3, 'Cara', 'HR', 45000), (4, 'Dan', 'Sales', 70000)],
    ['id', 'name', 'department', 'salary'],
)

df.orderBy(F.col('salary').desc(), F.col('name').asc()).show()
df.orderBy('department', 'name').show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | HR          | 45000
4  | Dan   | Sales       | 70000`,
      output: `+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  4|  Dan|      Sales| 70000|
|  2|  Bob|      Sales| 62000|
|  3| Cara|         HR| 45000|
+---+-----+-----------+------+

+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  3| Cara|         HR| 45000|
|  2|  Bob|      Sales| 62000|
|  4|  Dan|      Sales| 70000|
+---+-----+-----------+------+`,
      explanation:
        'orderBy sorts the whole DataFrame. It accepts column names or Column objects, with .asc() and .desc() to set the direction.',
      useCase:
        'Preparing a ranked report such as the highest paid employee per department.',
      tip: 'orderBy is a wide transformation and collects all rows into a small number of partitions. Sort late, after filtering, in big jobs.',
    },
    {
      id: 'a-014',
      title: 'Take the first N rows with limit',
      purpose: 'Return only a fixed number of rows.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000), (3, 'Cara', 45000), (4, 'Dan', 70000)],
    ['id', 'name', 'salary'],
)

df.orderBy(F.col('salary').desc()).limit(2).show()
print('limited rows:', df.limit(2).count())`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000
3  | Cara  | 45000
4  | Dan   | 70000`,
      output: `+---+-----+------+
| id| name|salary|
+---+-----+------+
|  1|Alice| 85000|
|  4|  Dan| 70000|
+---+-----+------+

limited rows: 2`,
      explanation:
        'limit(n) returns at most n rows. Combine it with orderBy when you need a top-N result instead of an arbitrary sample.',
      useCase:
        'Peeking at a file after a read, or returning the top 10 products by revenue.',
      tip: 'limit without orderBy is not "the first rows" in any meaningful sense: the rows are arbitrary because a DataFrame has no inherent order.',
    },
    {
      id: 'a-015',
      title: 'Stack DataFrames with union and unionByName',
      purpose: 'Combine rows from two DataFrames with the same columns.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `jan = spark.createDataFrame([(1, 'Alice', 500), (2, 'Bob', 300)], ['id', 'name', 'amount'])
feb = spark.createDataFrame([(3, 'Cara', 700)], ['id', 'name', 'amount'])

jan.union(feb).orderBy(F.col('id')).show()

feb_reordered = spark.createDataFrame([(4, 900, 'Dan')], ['id', 'amount', 'name'])
jan.unionByName(feb_reordered).orderBy(F.col('id')).show()

with_city = spark.createDataFrame([(5, 'Eve', 200, 'Berlin')], ['id', 'name', 'amount', 'city'])
jan.unionByName(with_city, allowMissingColumns=True).orderBy(F.col('id')).show()`,
      input: `jan: id | name  | amount        feb: id | name | amount
     1  | Alice | 500                3  | Cara | 700
     2  | Bob   | 300`,
      output: `+---+-----+------+
| id| name|amount|
+---+-----+------+
|  1|Alice|   500|
|  2|  Bob|   300|
|  3| Cara|   700|
+---+-----+------+

+---+-----+------+
| id| name|amount|
+---+-----+------+
|  1|Alice|   500|
|  2|  Bob|   300|
|  4|  Dan|   900|
+---+-----+------+

+---+-----+------+------+
| id| name|amount|  city|
+---+-----+------+------+
|  1|Alice|   500|  NULL|
|  2|  Bob|   300|  NULL|
|  5|  Eve|   200|Berlin|
+---+-----+------+------+`,
      explanation:
        'union stacks rows by column position, so the schemas must line up. unionByName matches columns by name, and allowMissingColumns fills absent columns with null.',
      useCase:
        'Appending daily files that may arrive with columns in a different order or with extra fields.',
      tip: 'union does not remove duplicates and does not reorder rows. Use distinct() after it if the inputs can overlap.',
    },
    {
      id: 'a-016',
      title: 'Actions: count, collect and take',
      purpose: 'Compare the three common ways to pull results out of a DataFrame.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import Row`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000), (3, 'Cara', 45000)],
    ['id', 'name', 'salary'],
)

print('count:', df.count())

rows = df.collect()
print('collect is a list of Row:', isinstance(rows, list), isinstance(rows[0], Row))
print('names:', [row.name for row in rows])

print('take(2):', df.take(2))`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000
3  | Cara  | 45000`,
      output: `count: 3
collect is a list of Row: True True
names: ['Alice', 'Bob', 'Cara']
take(2): [Row(id=1, name='Alice', salary=85000), Row(id=2, name='Bob', salary=62000)]`,
      explanation:
        'count returns a number, collect returns every row to the driver, and take(n) returns just n rows. All three are actions that run the query.',
      useCase:
        'Checking row counts after a load, and fetching a small result set for a downstream Python API call.',
      tip: 'collect() moves the whole result into driver memory. On a big DataFrame it can crash the driver: filter first or use take().',
    },
  ],
};
