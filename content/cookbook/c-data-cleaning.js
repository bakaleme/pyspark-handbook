export default {
  category: 'C',
  name: 'Data Cleaning',
  examples: [
    {
      id: 'c-001',
      title: 'Drop rows with any null',
      purpose: 'Remove incomplete rows with dropna.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR', 45000), (2, 'Bob', None, 62000), (3, None, 'Sales', None)],
    ['id', 'name', 'department', 'salary'],
)

print('rows before:', df.count())
print('rows after:', df.dropna().count())
df.dropna().orderBy(F.col('id')).show()`,
      input: `id | name  | department | salary
1  | Alice | HR         | 45000
2  | Bob   | null       | 62000
3  | null  | Sales      | null`,
      output: `rows before: 3
rows after: 1
+---+-----+----------+------+
| id| name|department|salary|
+---+-----+----------+------+
|  1|Alice|        HR| 45000|
+---+-----+----------+------+`,
      explanation:
        'dropna() without arguments removes every row that has at least one null. It is the strictest option.',
      useCase:
        'Discarding half-loaded records before an aggregation that breaks on nulls.',
      tip: 'This can throw away most of a sparse dataset. Prefer dropna(subset=[...]) on the columns that really matter.',
    },
    {
      id: 'c-002',
      title: 'Drop nulls on chosen columns or by threshold',
      purpose: 'Control which nulls cause a row to be removed.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR', 45000), (2, 'Bob', None, 62000), (3, None, 'Sales', None)],
    ['id', 'name', 'department', 'salary'],
)

df.dropna(subset=['department']).orderBy(F.col('id')).show()
df.dropna(thresh=3).orderBy(F.col('id')).show()`,
      input: `id | name  | department | salary
1  | Alice | HR         | 45000
2  | Bob   | null       | 62000
3  | null  | Sales      | null`,
      output: `+---+-----+----------+------+
| id| name|department|salary|
+---+-----+----------+------+
|  1|Alice|        HR| 45000|
|  3| NULL|     Sales|  NULL|
+---+-----+----------+------+

+---+-----+----------+------+
| id| name|department|salary|
+---+-----+----------+------+
|  1|Alice|        HR| 45000|
|  2|  Bob|      NULL| 62000|
+---+-----+----------+------+`,
      explanation:
        'subset limits the null check to the listed columns. thresh keeps a row only if it has at least that many non-null values.',
      useCase:
        'Requiring a customer id and a timestamp, while tolerating missing optional fields.',
      tip: 'thresh counts non-null values across all columns, so adding a new column changes which rows pass.',
    },
    {
      id: 'c-003',
      title: 'Fill nulls with constants',
      purpose: 'Replace nulls with default values using fillna.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR', 45000), (2, 'Bob', None, None), (3, 'Cara', 'Sales', None)],
    ['id', 'name', 'department', 'salary'],
)

df.fillna({'department': 'Unknown', 'salary': 0}).orderBy(F.col('id')).show()
df.fillna(0).orderBy(F.col('id')).show()`,
      input: `id | name  | department | salary
1  | Alice | HR         | 45000
2  | Bob   | null       | null
3  | Cara  | Sales      | null`,
      output: `+---+-----+----------+------+
| id| name|department|salary|
+---+-----+----------+------+
|  1|Alice|        HR| 45000|
|  2|  Bob|   Unknown|     0|
|  3| Cara|     Sales|     0|
+---+-----+----------+------+

+---+-----+----------+------+
| id| name|department|salary|
+---+-----+----------+------+
|  1|Alice|        HR| 45000|
|  2|  Bob|      NULL|     0|
|  3| Cara|     Sales|     0|
+---+-----+----------+------+`,
      explanation:
        'fillna accepts a dict to set a different default per column, or a single value that applies to all matching columns. A scalar only fills numeric columns.',
      useCase:
        'Making downstream sums safe by replacing missing amounts with zero.',
      tip: 'Filling a numeric column with the wrong sentinel (0 instead of null) silently changes averages. Choose defaults that make business sense.',
    },
    {
      id: 'c-004',
      title: 'Fill nulls with the column average',
      purpose: 'Replace missing numbers with a computed statistic.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 45000.0), (2, 'Bob', None), (3, 'Cara', 75000.0)],
    ['id', 'name', 'salary'],
)

avg_salary = df.select(F.round(F.avg('salary'), 2)).first()[0]
print('average used:', avg_salary)
df.fillna({'salary': avg_salary}).orderBy(F.col('id')).show()`,
      input: `id | name  | salary
1  | Alice | 45000.0
2  | Bob   | null
3  | Cara  | 75000.0`,
      output: `average used: 60000.0
+---+-----+-------+
| id| name| salary|
+---+-----+-------+
|  1|Alice|45000.0|
|  2|  Bob|60000.0|
|  3| Cara|75000.0|
+---+-----+-------+`,
      explanation:
        'first() runs the aggregation and returns a Row on the driver. The value is then used as the fill value for every null.',
      useCase:
        'Imputing missing measurements when a model or report cannot handle nulls.',
      tip: 'Mean imputation shrinks variance and hides missingness. Consider adding a flag column that records which rows were filled.',
    },
    {
      id: 'c-005',
      title: 'Replace specific values',
      purpose: 'Map inconsistent spellings to one canonical value.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('NY', 'active'), ('ny', 'ACTIVE'), ('CA', 'inactive')],
    ['state', 'status'],
)

df.replace({'NY': 'New York', 'ny': 'New York', 'CA': 'California'}, subset=['state']) \\
  .orderBy(F.col('state'), F.col('status')).show()`,
      input: `state | status
NY    | active
ny    | ACTIVE
CA    | inactive`,
      output: `+----------+--------+
|     state|  status|
+----------+--------+
|California|inactive|
|  New York|  active|
|  New York|  ACTIVE|
+----------+--------+`,
      explanation:
        'replace maps exact values to new ones. With a dict, every matching value in the subset columns is swapped.',
      useCase:
        'Unifying state codes or status labels coming from different source systems.',
      tip: 'replace matches whole values, not substrings, and is case-sensitive. "ny" and "NY" need separate entries.',
    },
    {
      id: 'c-006',
      title: 'Turn empty strings into nulls',
      purpose: 'Treat blank or whitespace-only strings as missing.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR'), (2, '', 'Sales'), (3, '   ', 'IT')],
    ['id', 'name', 'department'],
)

clean = df.withColumn(
    'name',
    F.when(F.trim(F.col('name')) == '', None).otherwise(F.trim(F.col('name'))),
)
clean.orderBy(F.col('id')).show()`,
      input: `id | name | department
1  | Alice| HR
2  | ""   | Sales
3  | "   "| IT`,
      output: `+---+-----+----------+
| id| name|department|
+---+-----+----------+
|  1|Alice|        HR|
|  2| NULL|     Sales|
|  3| NULL|        IT|
+---+-----+----------+`,
      explanation:
        'trim turns "   " into "", and when then replaces the empty result with null. This makes blank values behave like real missing data.',
      useCase:
        'Cleaning exports where optional text fields arrive as empty strings instead of null.',
      tip: 'dropna does not remove empty strings, so normalize them to null first if they should count as missing.',
    },
    {
      id: 'c-007',
      title: 'Remove duplicate rows',
      purpose: 'Keep one copy of each repeated record.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'HR'), (1, 'Alice', 'HR'), (2, 'Bob', 'Sales'), (2, 'Bob', 'Sales')],
    ['id', 'name', 'department'],
)

print('before:', df.count())
dedup = df.dropDuplicates()
print('after:', dedup.count())
dedup.orderBy(F.col('id')).show()`,
      input: `id | name  | department
1  | Alice | HR
1  | Alice | HR
2  | Bob   | Sales
2  | Bob   | Sales`,
      output: `before: 4
after: 2
+---+-----+----------+
| id| name|department|
+---+-----+----------+
|  1|Alice|        HR|
|  2|  Bob|     Sales|
+---+-----+----------+`,
      explanation:
        'dropDuplicates() with no arguments removes rows where every column is identical, just like distinct() but expressed as a cleaning step.',
      useCase:
        'Cleaning a file that was accidentally loaded twice.',
      tip: 'If duplicates differ in one column (for example a load timestamp), full-row dedupe keeps both. Deduplicate on the business key instead.',
    },
    {
      id: 'c-008',
      title: 'Standardize column names',
      purpose: 'Convert messy headers to lowercase snake_case.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000)],
    [' Employee ID ', 'Full Name', 'Annual Salary'],
)

renamed = df.select([
    F.col(c).alias(c.strip().lower().replace(' ', '_')) for c in df.columns
])
renamed.show()
print('columns:', renamed.columns)`,
      input: `" Employee ID " | "Full Name" | "Annual Salary"
1               | Alice       | 85000`,
      output: `+-----------+---------+-------------+
|employee_id|full_name|annual_salary|
+-----------+---------+-------------+
|          1|    Alice|        85000|
+-----------+---------+-------------+

columns: ['employee_id', 'full_name', 'annual_salary']`,
      explanation:
        'The list comprehension builds one alias per column: strip the spaces, lowercase, and replace spaces with underscores. select applies them all at once.',
      useCase:
        'Making headers from spreadsheets or vendor files predictable before they hit a table schema.',
      tip: 'Watch for collisions first: "Full Name" and "full name" both become full_name, and Spark then has two columns with the same name, which breaks later selects by name.',
    },
    {
      id: 'c-009',
      title: 'Convert columns to proper data types',
      purpose: 'Cast strings into int, decimal and date.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql import types as T`,
      code: `df = spark.createDataFrame(
    [('1', '85000.50', '2024-01-15'), ('2', '62000.00', '2024-02-20')],
    ['id', 'salary', 'signup_date'],
)
df.printSchema()

typed = df.select(
    F.col('id').cast(T.IntegerType()).alias('id'),
    F.col('salary').cast('decimal(10,2)').alias('salary'),
    F.to_date('signup_date', 'yyyy-MM-dd').alias('signup_date'),
)
typed.printSchema()
typed.show()`,
      input: `id | salary   | signup_date
1  | 85000.50 | 2024-01-15
2  | 62000.00 | 2024-02-20`,
      output: `root
 |-- id: string (nullable = true)
 |-- salary: string (nullable = true)
 |-- signup_date: string (nullable = true)

root
 |-- id: integer (nullable = true)
 |-- salary: decimal(10,2) (nullable = true)
 |-- signup_date: date (nullable = true)

+---+--------+-----------+
| id|  salary|signup_date|
+---+--------+-----------+
|  1|85000.50| 2024-01-15|
|  2|62000.00| 2024-02-20|
+---+--------+-----------+`,
      explanation:
        'cast changes the data type, while to_date parses a string into a real date using a Java date pattern. In Spark 4 ANSI mode an unparseable date raises an error; use try_to_date when bad values should become null.',
      useCase:
        'Typing a raw CSV landing table before it is written to a curated Parquet table.',
      tip: 'Use decimal for money, not double: doubles cannot represent cents exactly.',
    },
    {
      id: 'c-010',
      title: 'Quarantine invalid records',
      purpose: 'Split rows into valid and invalid groups instead of dropping bad data silently.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', '35'), (2, 'Bob', 'abc'), (3, 'Cara', None), (4, 'Dan', '42')],
    ['id', 'name', 'age'],
)

parsed = df.withColumn('age', F.col('age').try_cast('int'))
valid = parsed.filter(F.col('age').isNotNull())
invalid = parsed.filter(F.col('age').isNull())

print('valid:', valid.count(), 'invalid:', invalid.count())
valid.orderBy(F.col('id')).show()
invalid.orderBy(F.col('id')).show()`,
      input: `id | name  | age
1  | Alice | 35
2  | Bob   | abc
3  | Cara  | null
4  | Dan   | 42`,
      output: `valid: 2 invalid: 2
+---+-----+---+
| id| name|age|
+---+-----+---+
|  1|Alice| 35|
|  4|  Dan| 42|
+---+-----+---+

+---+----+----+
| id|name| age|
+---+----+----+
|  2| Bob|NULL|
|  3|Cara|NULL|
+---+----+----+`,
      explanation:
        'try_cast returns null instead of raising when a value cannot be converted (Spark 4 runs in ANSI mode by default). Filtering on isNotNull separates good rows from bad ones, and the bad rows can be saved for review.',
      useCase:
        'Writing rejected rows to a dead-letter table with the reason, instead of losing them.',
      tip: 'A missing value and a failed cast both show up as null here. If you must tell them apart, add a reason column like in example c-014.',    },
    {
      id: 'c-011',
      title: 'Trim every string column',
      purpose: 'Apply whitespace cleanup generically using the schema.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql import types as T`,
      code: `df = spark.createDataFrame(
    [('  Alice ', ' HR '), ('Bob  ', 'Sales')],
    ['name', 'department'],
)

string_cols = [f.name for f in df.schema.fields if isinstance(f.dataType, T.StringType)]
clean = df.select([
    F.trim(F.col(c)).alias(c) if c in string_cols else F.col(c) for c in df.columns
])
clean.show()`,
      input: `name      | department
"  Alice " | " HR "
"Bob  "   | Sales`,
      output: `+-----+----------+
| name|department|
+-----+----------+
|Alice|        HR|
|  Bob|     Sales|
+-----+----------+`,
      explanation:
        'schema.fields lists each column with its data type. The comprehension trims only the string columns and leaves every other column untouched.',
      useCase:
        'A generic cleaning step reused across many tables in a pipeline.',
      tip: 'Nested strings inside structs or arrays are not covered by this loop. Clean them with transform or higher-order functions.',
    },
    {
      id: 'c-012',
      title: 'Deduplicate and keep the latest record',
      purpose: 'Use a window to choose one row per key deterministically.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `df = spark.createDataFrame(
    [
        (1, 'Alice', 50000, '2024-01-10'),
        (1, 'Alice', 52000, '2024-03-15'),
        (2, 'Bob', 62000, '2024-02-01'),
    ],
    ['customer_id', 'name', 'salary', 'updated_at'],
)

w = Window.partitionBy('customer_id').orderBy(F.col('updated_at').desc())
latest = (
    df.withColumn('rn', F.row_number().over(w))
      .filter(F.col('rn') == 1)
      .drop('rn')
)
latest.orderBy(F.col('customer_id')).show()`,
      input: `customer_id | name  | salary | updated_at
1           | Alice | 50000  | 2024-01-10
1           | Alice | 52000  | 2024-03-15
2           | Bob   | 62000  | 2024-02-01`,
      output: `+-----------+-----+------+----------+
|customer_id| name|salary|updated_at|
+-----------+-----+------+----------+
|          1|Alice| 52000|2024-03-15|
|          2|  Bob| 62000|2024-02-01|
+-----------+-----+------+----------+`,
      explanation:
        'row_number numbers rows inside each customer, newest first. Keeping number 1 leaves exactly one row per customer, and the row is predictable.',
      useCase:
        'Building a current-state table from an append-only history of changes.',
      tip: 'dropDuplicates keeps an arbitrary row. When "latest" matters, always use this window pattern.',
    },
    {
      id: 'c-013',
      title: 'Count nulls per column',
      purpose: 'Profile missing values before choosing a cleaning strategy.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 45000), (2, None, None), (3, 'Cara', None)],
    ['id', 'name', 'salary'],
)

null_counts = df.select([
    F.sum(F.when(F.col(c).isNull(), 1).otherwise(0)).alias(c) for c in df.columns
])
null_counts.show()`,
      input: `id | name  | salary
1  | Alice | 45000
2  | null  | null
3  | Cara  | null`,
      output: `+---+----+------+
| id|name|salary|
+---+----+------+
|  0|   1|     2|
+---+----+------+`,
      explanation:
        'For each column, when(...isNull(), 1) produces 1 for nulls and 0 otherwise, and sum adds them up. One pass over the data profiles every column.',
      useCase:
        'Deciding which columns can be dropped, filled or used as a join key.',
      tip: 'Run this before fillna or dropna: you cannot choose the right cleaning rule without knowing where the gaps are.',
    },
    {
      id: 'c-014',
      title: 'Handle invalid numeric values with a reason',
      purpose: 'Cast defensively and record why a record was rejected.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('100', 'A'), ('not-a-number', 'B'), (None, 'C'), ('250', 'D')],
    ['amount', 'label'],
)

checked = (
    df.withColumn('amount_int', F.col('amount').try_cast('int'))
      .withColumn(
          'reject_reason',
          F.when(F.col('amount').isNull(), 'missing')
           .when(F.col('amount_int').isNull(), 'not a number'),
      )
)
checked.show()`,
      input: `amount       | label
100          | A
not-a-number | B
null         | C
250          | D`,
      output: `+------------+-----+----------+-------------+
|      amount|label|amount_int|reject_reason|
+------------+-----+----------+-------------+
|         100|    A|       100|         NULL|
|not-a-number|    B|      NULL| not a number|
|        NULL|    C|      NULL|      missing|
|         250|    D|       250|         NULL|
+------------+-----+----------+-------------+`,
      explanation:
        'The first when catches truly missing values, the second catches values that try_cast could not convert. Both branches are checked in order, so each row gets one reason.',
      useCase:
        'Producing an audit column next to a parsed value so rejected rows can be explained to the data owner.',
      tip: 'Keep the original string column next to the parsed one, as here, so a rejected row can still be explained.',
    },
  ],
};
