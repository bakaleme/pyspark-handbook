export default {
  category: 'B',
  name: 'Column Operations',
  examples: [
    {
      id: 'b-001',
      title: 'Reference columns with col',
      purpose: 'Build Column objects that can be reused in select, filter and withColumn.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)

salary = F.col('salary')
df.select(F.col('name'), salary * 12).show()
df.filter(salary > 60000).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `+-----+-------------+
| name|(salary * 12)|
+-----+-------------+
|Alice|      1020000|
|  Bob|       744000|
+-----+-------------+

+---+-----+-----------+------+
| id| name| department|salary|
+---+-----+-----------+------+
|  1|Alice|Engineering| 85000|
|  2|  Bob|      Sales| 62000|
+---+-----+-----------+------+`,
      explanation:
        'col("name") returns a Column expression for that field. You can store it in a variable and reuse it, combine it with operators, or pass it to any DataFrame method.',
      useCase:
        'Defining a business rule once, for example a reusable revenue expression, and applying it in several queries.',
      tip: 'col only resolves against the current DataFrame. After a join with duplicate column names it can be ambiguous: qualify with df["name"].',
    },
    {
      id: 'b-002',
      title: 'Add constant values with lit',
      purpose: 'Create a Column with a fixed literal value.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000)],
    ['id', 'name', 'salary'],
)

df.withColumn('company', F.lit('Acme Corp')) \\
  .withColumn('processed_year', F.lit(2026)) \\
  .show()`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000`,
      output: `+---+-----+------+---------+--------------+
| id| name|salary|  company|processed_year|
+---+-----+------+---------+--------------+
|  1|Alice| 85000|Acme Corp|          2026|
|  2|  Bob| 62000|Acme Corp|          2026|
+---+-----+------+---------+--------------+`,
      explanation:
        'lit wraps a Python value in a Column so Spark can use it in expressions. withColumn then adds it to every row.',
      useCase:
        'Tagging rows with a source system, a load date or a constant batch id before writing to a table.',
      tip: "Do not use a plain Python string where a Column is expected: F.concat('name', '-') treats '-' as a column name. Wrap constants with F.lit('-').",
    },
    {
      id: 'b-003',
      title: 'Write expressions with expr',
      purpose: 'Use SQL syntax inside the DataFrame API.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)

df.select('name', F.expr('salary * 1.1').alias('raised_salary')).show()
df.withColumn(
    'band',
    F.expr("case when salary >= 70000 then 'high' else 'standard' end"),
).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `+-----+-------------+
| name|raised_salary|
+-----+-------------+
|Alice|      93500.0|
|  Bob|      68200.0|
+-----+-------------+

+---+-----+-----------+------+--------+
| id| name| department|salary|    band|
+---+-----+-----------+------+--------+
|  1|Alice|Engineering| 85000|    high|
|  2|  Bob|      Sales| 62000|standard|
+---+-----+-----------+------+--------+`,
      explanation:
        'expr parses a SQL expression string into a Column. It is handy for functions or case expressions that are shorter in SQL than in the Python API.',
      useCase:
        'Reusing a validated SQL snippet from an analytics team inside a PySpark job.',
      tip: 'expr is resolved at runtime: a typo fails when the query is analyzed, not when Python parses the line. Keep expressions small and tested.',
    },
    {
      id: 'b-004',
      title: 'Rename columns with alias',
      purpose: 'Give selected columns clearer names.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000)],
    ['id', 'name', 'department', 'salary'],
)

df.select(
    F.col('name').alias('employee_name'),
    F.col('department').alias('dept'),
    F.col('salary').cast('double').alias('salary_usd'),
).show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000`,
      output: `+-------------+-----------+----------+
|employee_name|       dept|salary_usd|
+-------------+-----------+----------+
|        Alice|Engineering|   85000.0|
|          Bob|      Sales|   62000.0|
+-------------+-----------+----------+`,
      explanation:
        'alias renames the output of a Column expression. It only works inside select, selectExpr or withColumn, not on a DataFrame directly.',
      useCase:
        'Mapping raw source names (col_1, AMT) to clean, documented column names in a silver table.',
      tip: 'To rename many columns at once, use df.toDF(*new_names) or select with a list comprehension of aliases.',
    },
    {
      id: 'b-005',
      title: 'Convert types with cast',
      purpose: 'Change a column from string to number or date and back.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql import types as T`,
      code: `df = spark.createDataFrame(
    [('1', '85000.50'), ('2', '62000.00')],
    ['id', 'salary'],
)
df.printSchema()

typed = df.select(
    F.col('id').cast(T.IntegerType()).alias('id'),
    F.col('salary').cast('double').alias('salary'),
)
typed.printSchema()
typed.show()`,
      input: `id | salary
1  | 85000.50
2  | 62000.00`,
      output: `root
 |-- id: string (nullable = true)
 |-- salary: string (nullable = true)

root
 |-- id: integer (nullable = true)
 |-- salary: double (nullable = true)

+---+-------+
| id| salary|
+---+-------+
|  1|85000.5|
|  2|62000.0|
+---+-------+`,
      explanation:
        'cast converts a column to another type. Pass a type name like "int" or "double", or a DataType object such as T.IntegerType().',
      useCase:
        'Fixing types after reading a CSV, where every column arrives as a string.',
      tip: 'In Spark 4 ANSI mode is on by default, so an invalid cast raises an error. Use try_cast() when bad values should become null instead.',
    },
    {
      id: 'b-006',
      title: 'Conditional logic with when and otherwise',
      purpose: 'Build if/else style columns.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000), (3, 'Cara', 45000)],
    ['id', 'name', 'salary'],
)

df.withColumn(
    'bonus',
    F.when(F.col('salary') >= 80000, 10000)
     .when(F.col('salary') >= 60000, 5000)
     .otherwise(2000),
).show()`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000
3  | Cara  | 45000`,
      output: `+---+-----+------+-----+
| id| name|salary|bonus|
+---+-----+------+-----+
|  1|Alice| 85000|10000|
|  2|  Bob| 62000| 5000|
|  3| Cara| 45000| 2000|
+---+-----+------+-----+`,
      explanation:
        'when evaluates conditions in order and returns the value of the first match. otherwise is the else branch and is returned as null if you omit it.',
      useCase:
        'Assigning tiers, flags or buckets such as high/medium/low value customers.',
      tip: 'Always add otherwise when the column must not be null. Order the when branches from most to least specific.',
    },
    {
      id: 'b-007',
      title: 'Match a list of values with isin',
      purpose: 'Filter rows whose column is in a set of values.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering'), (2, 'Bob', 'Sales'), (3, 'Cara', 'HR'), (4, 'Dan', 'Legal')],
    ['id', 'name', 'department'],
)

df.filter(F.col('department').isin(['Sales', 'HR'])).show()`,
      input: `id | name  | department
1  | Alice | Engineering
2  | Bob   | Sales
3  | Cara  | HR
4  | Dan   | Legal`,
      output: `+---+----+----------+
| id|name|department|
+---+----+----------+
|  2| Bob|     Sales|
|  3|Cara|        HR|
+---+----+----------+`,
      explanation:
        'isin returns true when the column value equals any value in the list. It is a compact alternative to chaining many OR conditions.',
      useCase:
        'Keeping only the countries, statuses or product lines that are in scope for a pipeline.',
      tip: 'isin with a very long list (thousands of values) is slow. Broadcast-join against a small reference DataFrame instead.',
    },
    {
      id: 'b-008',
      title: 'Range checks with between',
      purpose: 'Filter values inside an inclusive range.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000), (3, 'Cara', 45000), (4, 'Dan', 95000)],
    ['id', 'name', 'salary'],
)

df.filter(F.col('salary').between(50000, 85000)).show()
df.filter(~F.col('salary').between(50000, 85000)).show()`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000
3  | Cara  | 45000
4  | Dan   | 95000`,
      output: `+---+-----+------+
| id| name|salary|
+---+-----+------+
|  1|Alice| 85000|
|  2|  Bob| 62000|
+---+-----+------+

+---+----+------+
| id|name|salary|
+---+----+------+
|  3|Cara| 45000|
|  4| Dan| 95000|
+---+----+------+`,
      explanation:
        'between(lower, upper) is equivalent to lower <= value <= upper. Both bounds are included. Negate it with ~ to keep values outside the range.',
      useCase:
        'Validating that ages, prices or timestamps fall inside allowed bounds.',
      tip: 'null between anything returns null, and a filter drops null rows. If nulls must pass, add isNull() to the condition.',
    },
    {
      id: 'b-009',
      title: 'Join strings with concat',
      purpose: 'Combine several string columns into one.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Alice', 'Engineering'), ('Bob', 'Sales')],
    ['name', 'department'],
)

df.withColumn(
    'label',
    F.concat(F.col('name'), F.lit(' ('), F.col('department'), F.lit(')')),
).show()`,
      input: `name  | department
Alice | Engineering
Bob   | Sales`,
      output: `+-----+-----------+-------------------+
| name| department|              label|
+-----+-----------+-------------------+
|Alice|Engineering|Alice (Engineering)|
|  Bob|      Sales|        Bob (Sales)|
+-----+-----------+-------------------+`,
      explanation:
        'concat joins columns and literal values into a single string. Every argument must be a Column, so wrap plain strings with lit.',
      useCase:
        'Building a display name or a composite key such as region + "-" + product code.',
      tip: 'concat returns null if any input is null. Use concat_ws if you want nulls skipped.',
    },
    {
      id: 'b-010',
      title: 'Join strings with concat_ws',
      purpose: 'Concatenate with a separator and skip nulls.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Alice', 'Berlin', 'Engineering'), ('Bob', 'Paris', 'Sales')],
    ['name', 'city', 'department'],
)

df.withColumn('location', F.concat_ws(' / ', 'city', 'department')).show()
df.withColumn('full', F.concat_ws('-', 'name', F.lit(None), 'city')).show()`,
      input: `name  | city   | department
Alice | Berlin | Engineering
Bob   | Paris  | Sales`,
      output: `+-----+------+-----------+--------------------+
| name|  city| department|            location|
+-----+------+-----------+--------------------+
|Alice|Berlin|Engineering|Berlin / Engineering|
|  Bob| Paris|      Sales|       Paris / Sales|
+-----+------+-----------+--------------------+

+-----+------+-----------+------------+
| name|  city| department|        full|
+-----+------+-----------+------------+
|Alice|Berlin|Engineering|Alice-Berlin|
|  Bob| Paris|      Sales|   Bob-Paris|
+-----+------+-----------+------------+`,
      explanation:
        'concat_ws takes a separator first, then any number of columns. Null arguments are skipped, so no unwanted separator is left behind.',
      useCase:
        'Assembling human-readable addresses or labels where some fields can be missing.',
      tip: 'The separator is a plain Python string, not a Column. Do not wrap it with lit.',
    },
    {
      id: 'b-011',
      title: 'Split strings into arrays',
      purpose: 'Break a delimited string into an array with split.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('alice@example.com', '2024-01-15'), ('bob@company.org', '2024-02-20')],
    ['email', 'signup_date'],
)

parts = F.split('email', '@')
df.select(parts.getItem(0).alias('user'), parts.getItem(1).alias('domain')).show()
df.select(F.split('signup_date', '-').alias('date_parts')).show()`,
      input: `email             | signup_date
alice@example.com | 2024-01-15
bob@company.org   | 2024-02-20`,
      output: `+-----+-----------+
| user|     domain|
+-----+-----------+
|alice|example.com|
|  bob|company.org|
+-----+-----------+

+--------------+
|    date_parts|
+--------------+
|[2024, 01, 15]|
|[2024, 02, 20]|
+--------------+`,
      explanation:
        'split returns an array of strings. Access elements with getItem(index) or [index], and note that indexing starts at 0.',
      useCase:
        'Parsing key-value tags, emails or dates that arrive packed inside one column.',
      tip: 'The pattern is a regular expression, so "." matches any character. Escape it or use a plain character like "-" when you mean a literal.',
    },
    {
      id: 'b-012',
      title: 'Trim whitespace',
      purpose: 'Remove leading and trailing spaces with trim, ltrim and rtrim.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('  Alice ', ' Sales '), (' Bob  ', 'HR')],
    ['name', 'department'],
)

df.select(F.trim('name').alias('name'), F.trim('department').alias('department')).show()
df.select(F.ltrim('name').alias('left_trimmed'), F.rtrim('name').alias('right_trimmed')).show()`,
      input: `name      | department
"  Alice " | " Sales "
" Bob  "   | HR`,
      output: `+-----+----------+
| name|department|
+-----+----------+
|Alice|     Sales|
|  Bob|        HR|
+-----+----------+

+------------+-------------+
|left_trimmed|right_trimmed|
+------------+-------------+
|      Alice |        Alice|
|       Bob  |          Bob|
+------------+-------------+`,
      explanation:
        'trim removes spaces from both ends of a string, ltrim only from the left and rtrim only from the right.',
      useCase:
        'Normalizing manually entered names and codes before joins, where "HR " and "HR" must match.',
      tip: 'trim only removes spaces. To strip other characters, use regexp_replace with a character class.',
    },
    {
      id: 'b-013',
      title: 'Replace text with regexp_replace',
      purpose: 'Clean or mask strings with a regular expression.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('(555) 123-4567', 'alice@example.com'), ('555.987.6543', 'bob@company.org')],
    ['phone', 'email'],
)

df.select(F.regexp_replace('phone', r'[^0-9]', '').alias('phone_digits')).show()
df.select(F.regexp_replace('email', r'@.*$', '@company.com').alias('company_email')).show()`,
      input: `phone         | email
(555) 123-4567 | alice@example.com
555.987.6543  | bob@company.org`,
      output: `+------------+
|phone_digits|
+------------+
|  5551234567|
|  5559876543|
+------------+

+-----------------+
|    company_email|
+-----------------+
|alice@company.com|
|  bob@company.com|
+-----------------+`,
      explanation:
        'regexp_replace replaces every match of the pattern with the replacement string. Here non-digits are removed from phone numbers.',
      useCase:
        'Standardizing phone numbers, masking emails or stripping currency symbols before casting.',
      tip: 'Use a raw Python string (r"...") for the pattern. In the replacement, $1 refers to a captured group.',
    },
    {
      id: 'b-014',
      title: 'Extract text with regexp_extract',
      purpose: 'Pull a captured group out of a string.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('alice@example.com', '2024-01-15'), ('bob@company.org', '2024-02-20')],
    ['email', 'signup_date'],
)

df.select(
    F.regexp_extract('email', r'^([^@]+)@', 1).alias('user'),
    F.regexp_extract('email', r'@([^.]+\\.[a-z]+)$', 1).alias('domain'),
    F.regexp_extract('signup_date', r'(\\d{4})-(\\d{2})-(\\d{2})', 2).alias('month'),
).show()`,
      input: `email             | signup_date
alice@example.com | 2024-01-15
bob@company.org   | 2024-02-20`,
      output: `+-----+-----------+-----+
| user|     domain|month|
+-----+-----------+-----+
|alice|example.com|   01|
|  bob|company.org|   02|
+-----+-----------+-----+`,
      explanation:
        'regexp_extract returns the group at the given index (1 is the first parenthesis group). If the pattern does not match, it returns an empty string.',
      useCase:
        'Parsing structured codes out of free text, such as an order id from a message body.',
      tip: 'The index is easy to get wrong: group 0 is the whole match. Test the pattern on one row before running it on a big table.',
    },
    {
      id: 'b-015',
      title: 'Change case with upper and lower',
      purpose: 'Normalize text case.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Alice', 'Engineering'), ('BOB', 'sales')],
    ['name', 'department'],
)

df.select(
    F.upper('name').alias('name_upper'),
    F.lower('department').alias('dept_lower'),
).show()`,
      input: `name  | department
Alice | Engineering
BOB   | sales`,
      output: `+----------+-----------+
|name_upper| dept_lower|
+----------+-----------+
|     ALICE|engineering|
|       BOB|      sales|
+----------+-----------+`,
      explanation:
        'upper and lower convert a string to all uppercase or all lowercase. They are commonly used before comparisons or joins.',
      useCase:
        'Making country codes and email domains consistent before deduplication.',
      tip: 'Lowercasing one side of a join is not enough: normalize both sides, otherwise "HR" and "hr" still differ.',
    },
    {
      id: 'b-016',
      title: 'Extract substrings',
      purpose: 'Take part of a string by position with substring.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Alice Johnson', '555-123-4567'), ('Bob Smith', '555-987-6543')],
    ['name', 'phone'],
)

df.select(
    F.substring('name', 1, 5).alias('first5'),
    F.substring('phone', -4, 4).alias('last4'),
).show()`,
      input: `name          | phone
Alice Johnson | 555-123-4567
Bob Smith     | 555-987-6543`,
      output: `+------+-----+
|first5|last4|
+------+-----+
| Alice| 4567|
| Bob S| 6543|
+------+-----+`,
      explanation:
        'substring(str, pos, len) returns len characters starting at position pos. Positions are 1-based, and a negative pos counts from the end.',
      useCase:
        'Extracting a year from a code, or the last four digits of a card or phone number.',
      tip: 'substring is 1-based, unlike Python slicing. substring(name, 1, 5) returns the first five characters.',
    },
    {
      id: 'b-017',
      title: 'Numeric operations and rounding',
      purpose: 'Do arithmetic on columns and round the result.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000.0), (2, 'Bob', 62000.0)],
    ['id', 'name', 'salary'],
)

df.select(
    'name',
    F.round(F.col('salary') / 12, 2).alias('monthly'),
    F.round(F.col('salary'), -3).alias('salary_rounded'),
).show()`,
      input: `id | name  | salary
1  | Alice | 85000.0
2  | Bob   | 62000.0`,
      output: `+-----+-------+--------------+
| name|monthly|salary_rounded|
+-----+-------+--------------+
|Alice|7083.33|       85000.0|
|  Bob|5166.67|       62000.0|
+-----+-------+--------------+`,
      explanation:
        'Arithmetic operators on Columns are element-wise. round(value, scale) rounds to the given number of decimals; a negative scale rounds to thousands.',
      useCase:
        'Converting annual salaries to monthly amounts, or rounding money before writing reports.',
      tip: 'Integer division by zero raises an error in Spark SQL. Guard the denominator with when(col != 0, ...).',
    },
    {
      id: 'b-018',
      title: 'Chain column operations',
      purpose: 'Combine trim, lower, split and aliases in one pipeline.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('  Alice.Smith@Example.COM  ',), (' bob@company.org ',)],
    ['raw_email'],
)

clean = (
    df.withColumn('email', F.lower(F.trim(F.col('raw_email'))))
      .withColumn('user', F.split(F.col('email'), '@').getItem(0))
      .withColumn('domain', F.split(F.col('email'), '@').getItem(1))
      .drop('raw_email')
)
clean.show(truncate=False)`,
      input: `raw_email
"  Alice.Smith@Example.COM  "
" bob@company.org "`,
      output: `+-----------------------+-----------+-----------+
|email                  |user       |domain     |
+-----------------------+-----------+-----------+
|alice.smith@example.com|alice.smith|example.com|
|bob@company.org        |bob        |company.org|
+-----------------------+-----------+-----------+`,
      explanation:
        'Each withColumn adds one step, and the next step can use the column created before it. The chain reads top to bottom like a small cleaning recipe.',
      useCase:
        'Normalizing contact emails before deduplicating customers.',
      tip: 'Repeated withColumn calls create a long plan. For many derived columns, one select with all expressions is easier for Spark to optimize.',
    },
  ],
};
