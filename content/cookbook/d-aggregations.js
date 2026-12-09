export default {
  category: 'D',
  name: 'Aggregations',
  examples: [
    {
      id: 'd-001',
      title: 'Count rows per group',
      purpose: 'Group by a column and count how many rows fall in each group.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering'), (2, 'Bob', 'Sales'), (3, 'Cara', 'Engineering'), (4, 'Dan', 'HR')],
    ['id', 'name', 'department'],
)

df.groupBy('department').count().orderBy(F.col('count').desc()).show()`,
      input: `id | name  | department
1  | Alice | Engineering
2  | Bob   | Sales
3  | Cara  | Engineering
4  | Dan   | HR`,
      output: `+-----------+-----+
| department|count|
+-----------+-----+
|Engineering|    2|
|      Sales|    1|
|         HR|    1|
+-----------+-----+`,
      explanation:
        'groupBy builds one group per distinct value and count() returns the number of rows in each group. The result has one row per department.',
      useCase:
        'Checking how many events each source system sends, or how many employees each department has.',
      tip: 'count() after groupBy is a wide operation because rows of the same group must meet in one partition.',
    },
    {
      id: 'd-002',
      title: 'Sum, average, min and max',
      purpose: 'Apply the four classic aggregate functions in one pass.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 85000), (2, 'Bob', 62000), (3, 'Cara', 45000), (4, 'Dan', 70000)],
    ['id', 'name', 'salary'],
)

df.agg(
    F.sum('salary').alias('total'),
    F.avg('salary').alias('average'),
    F.min('salary').alias('minimum'),
    F.max('salary').alias('maximum'),
).show()`,
      input: `id | name  | salary
1  | Alice | 85000
2  | Bob   | 62000
3  | Cara  | 45000
4  | Dan   | 70000`,
      output: `+------+-------+-------+-------+
| total|average|minimum|maximum|
+------+-------+-------+-------+
|262000|65500.0|  45000|  85000|
+------+-------+-------+-------+`,
      explanation:
        'agg applies aggregate expressions to the whole DataFrame and returns a single row. Aliases give the output columns readable names.',
      useCase:
        'A quick profile of a numeric column before building a dashboard.',
      tip: 'avg ignores nulls and returns a double. Round it when the raw floating point value is not useful.',
    },
    {
      id: 'd-003',
      title: 'Multiple aggregations per group',
      purpose: 'Compute several metrics for each group in one agg call.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 85000), (2, 'Bob', 'Sales', 62000),
     (3, 'Cara', 'Engineering', 45000), (4, 'Dan', 'Sales', 70000)],
    ['id', 'name', 'department', 'salary'],
)

df.groupBy('department').agg(
    F.count('*').alias('employees'),
    F.round(F.avg('salary'), 2).alias('avg_salary'),
    F.max('salary').alias('top_salary'),
).orderBy('department').show()`,
      input: `id | name  | department  | salary
1  | Alice | Engineering | 85000
2  | Bob   | Sales       | 62000
3  | Cara  | Engineering | 45000
4  | Dan   | Sales       | 70000`,
      output: `+-----------+---------+----------+----------+
| department|employees|avg_salary|top_salary|
+-----------+---------+----------+----------+
|Engineering|        2|   65000.0|     85000|
|      Sales|        2|   66000.0|     70000|
+-----------+---------+----------+----------+`,
      explanation:
        'agg accepts any number of aggregate expressions at once. Each expression becomes an output column, so one shuffle produces every metric.',
      useCase:
        'A department-level summary with headcount, average pay and the top salary.',
      tip: 'Avoid calling groupBy once per metric. One agg with several expressions reads the data once instead of many times.',
    },
    {
      id: 'd-004',
      title: 'Count distinct values',
      purpose: 'Count unique values per group with countDistinct.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 'Berlin'), (2, 'Bob', 'Sales', 'Berlin'),
     (3, 'Cara', 'Engineering', 'Paris'), (4, 'Dan', 'HR', 'Paris')],
    ['id', 'name', 'department', 'city'],
)

df.groupBy('department').agg(
    F.count('*').alias('employees'),
    F.countDistinct('city').alias('cities'),
).orderBy('department').show()

df.agg(F.countDistinct('city').alias('all_cities')).show()`,
      input: `id | name  | department  | city
1  | Alice | Engineering | Berlin
2  | Bob   | Sales       | Berlin
3  | Cara  | Engineering | Paris
4  | Dan   | HR          | Paris`,
      output: `+-----------+---------+------+
| department|employees|cities|
+-----------+---------+------+
|Engineering|        2|     2|
|         HR|        1|     1|
|      Sales|        1|     1|
+-----------+---------+------+

+----------+
|all_cities|
+----------+
|         2|
+----------+`,
      explanation:
        'countDistinct counts unique values instead of rows. Per department it answers "how many different cities do these employees sit in?".',
      useCase:
        'Measuring unique active users per country, or distinct products per order.',
      tip: 'countDistinct uses memory proportional to the number of distinct values. For huge cardinality use approx_count_distinct.',
    },
    {
      id: 'd-005',
      title: 'Aggregate different columns together',
      purpose: 'Combine sums and counts over several measures in one result.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `orders = spark.createDataFrame(
    [(101, 1, 250.0, 2), (102, 1, 80.0, 1), (103, 2, 500.0, 5), (104, 2, 120.0, 1)],
    ['order_id', 'customer_id', 'amount', 'items'],
)

orders.groupBy('customer_id').agg(
    F.count('order_id').alias('orders'),
    F.sum('items').alias('items_bought'),
    F.sum('amount').alias('revenue'),
    F.round(F.avg('amount'), 2).alias('avg_order_value'),
).orderBy('customer_id').show()`,
      input: `order_id | customer_id | amount | items
101      | 1           | 250.0  | 2
102      | 1           | 80.0   | 1
103      | 2           | 500.0  | 5
104      | 2           | 120.0  | 1`,
      output: `+-----------+------+------------+-------+---------------+
|customer_id|orders|items_bought|revenue|avg_order_value|
+-----------+------+------------+-------+---------------+
|          1|     2|           3|  330.0|          165.0|
|          2|     2|           6|  620.0|          310.0|
+-----------+------+------------+-------+---------------+`,
      explanation:
        'Each aggregate can target a different column: count order ids, sum items, sum amount. The grouping key is the only column that must be shared.',
      useCase:
        'A customer 360 summary with order count, units bought and revenue.',
      tip: 'Summing a count column that was already aggregated is fine, but never sum an average: recompute it from the raw values.',
    },
    {
      id: 'd-006',
      title: 'Conditional aggregation',
      purpose: 'Aggregate only rows that match a condition using when inside agg.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `orders = spark.createDataFrame(
    [(101, 1, 'completed', 250.0), (102, 1, 'cancelled', 80.0),
     (103, 2, 'completed', 500.0), (104, 2, 'completed', 120.0)],
    ['order_id', 'customer_id', 'status', 'amount'],
)

orders.groupBy('customer_id').agg(
    F.sum(F.when(F.col('status') == 'completed', F.col('amount')).otherwise(0)).alias('completed_revenue'),
    F.count(F.when(F.col('status') == 'cancelled', 1)).alias('cancelled_orders'),
).orderBy('customer_id').show()`,
      input: `order_id | customer_id | status    | amount
101      | 1           | completed | 250.0
102      | 1           | cancelled | 80.0
103      | 2           | completed | 500.0
104      | 2           | completed | 120.0`,
      output: `+-----------+-----------------+----------------+
|customer_id|completed_revenue|cancelled_orders|
+-----------+-----------------+----------------+
|          1|            250.0|               1|
|          2|            620.0|               0|
+-----------+-----------------+----------------+`,
      explanation:
        'when filters values inside the aggregate: only completed amounts are summed, and count ignores nulls so cancelled orders are counted separately.',
      useCase:
        'One pass that produces revenue by status instead of filtering and aggregating several times.',
      tip: 'Use otherwise(0) for sums, but not for averages or counts, where a zero would corrupt the result.',
    },
    {
      id: 'd-007',
      title: 'Pivot rows into columns',
      purpose: 'Turn one column\'s values into separate output columns.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Engineering', 'Berlin', 85000), ('Engineering', 'Paris', 45000),
     ('Sales', 'Berlin', 62000), ('Sales', 'Paris', 70000)],
    ['department', 'city', 'salary'],
)

df.groupBy('department').pivot('city').agg(F.sum('salary')).orderBy('department').show()`,
      input: `department  | city   | salary
Engineering | Berlin | 85000
Engineering | Paris  | 45000
Sales       | Berlin | 62000
Sales       | Paris  | 70000`,
      output: `+-----------+------+-----+
| department|Berlin|Paris|
+-----------+------+-----+
|Engineering| 85000|45000|
|      Sales| 62000|70000|
+-----------+------+-----+`,
      explanation:
        'pivot takes the distinct values of a column and turns each into an output column. The agg decides what fills the cells, here the salary sum.',
      useCase:
        'Building a cross-tab report of revenue per region and month.',
      tip: 'Spark must compute the distinct pivot values. If you know them, pass them explicitly with pivot("city", ["Berlin", "Paris"]) to avoid an extra pass.',
    },
    {
      id: 'd-008',
      title: 'Unpivot wide columns into rows',
      purpose: 'Turn several columns into metric/value pairs with stack.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `wide = spark.createDataFrame(
    [('Engineering', 85000, 90000), ('Sales', 62000, 58000)],
    ['department', 'min_salary', 'max_salary'],
)

long = wide.selectExpr(
    'department',
    "stack(2, 'min_salary', min_salary, 'max_salary', max_salary) as (metric, value)",
)
long.orderBy(F.col('department'), F.col('metric')).show()`,
      input: `department  | min_salary | max_salary
Engineering | 85000      | 90000
Sales       | 62000      | 58000`,
      output: `+-----------+----------+-----+
| department|    metric|value|
+-----------+----------+-----+
|Engineering|max_salary|90000|
|Engineering|min_salary|85000|
|      Sales|max_salary|58000|
|      Sales|min_salary|62000|
+-----------+----------+-----+`,
      explanation:
        'stack(n, ...) emits n rows per input row. Each pair is a label and a value, and the alias names the two generated columns.',
      useCase:
        'Normalizing a wide report table into a long format that is easier to store and chart.',
      tip: 'Every value in the stack must have the same type, otherwise Spark silently casts them to a common type.',
    },
    {
      id: 'd-009',
      title: 'Find duplicate records',
      purpose: 'Detect repeated business keys with groupBy and having-style filtering.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 500), (2, 'Bob', 300), (3, 'Alice', 250), (4, 'Cara', 100)],
    ['txn_id', 'customer', 'amount'],
)

dupes = df.groupBy('customer').count().filter(F.col('count') > 1)
dupes.show()

df.join(dupes.select('customer'), 'customer').orderBy('customer', 'txn_id').show()`,
      input: `txn_id | customer | amount
1      | Alice    | 500
2      | Bob      | 300
3      | Alice    | 250
4      | Cara     | 100`,
      output: `+--------+-----+
|customer|count|
+--------+-----+
|   Alice|    2|
+--------+-----+

+--------+------+------+
|customer|txn_id|amount|
+--------+------+------+
|   Alice|     1|   500|
|   Alice|     3|   250|
+--------+------+------+`,
      explanation:
        'Grouping by the business key and keeping groups with count > 1 finds repeated keys. Joining that list back to the table shows the full duplicate rows.',
      useCase:
        'Investigating a payment feed where one customer should not have two active records.',
      tip: 'This is the SQL HAVING pattern: filter after aggregation, never before it.',
    },
    {
      id: 'd-010',
      title: 'Group by more than one column',
      purpose: 'Aggregate by a composite key.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Alice', 'Engineering', 'Berlin', 85000), (2, 'Bob', 'Engineering', 'Berlin', 62000),
     (3, 'Cara', 'Engineering', 'Paris', 45000), (4, 'Dan', 'Sales', 'Paris', 70000)],
    ['id', 'name', 'department', 'city', 'salary'],
)

df.groupBy('department', 'city').agg(
    F.count('*').alias('employees'),
    F.round(F.avg('salary'), 0).alias('avg_salary'),
).orderBy('department', 'city').show()`,
      input: `id | name  | department  | city   | salary
1  | Alice | Engineering | Berlin | 85000
2  | Bob   | Engineering | Berlin | 62000
3  | Cara  | Engineering | Paris  | 45000
4  | Dan   | Sales       | Paris  | 70000`,
      output: `+-----------+------+---------+----------+
| department|  city|employees|avg_salary|
+-----------+------+---------+----------+
|Engineering|Berlin|        2|   73500.0|
|Engineering| Paris|        1|   45000.0|
|      Sales| Paris|        1|   70000.0|
+-----------+------+---------+----------+`,
      explanation:
        'Passing several columns to groupBy creates one group per unique combination. Here each department/city pair gets its own row.',
      useCase:
        'Regional headcount and pay summaries for an HR dashboard.',
      tip: 'A group with one employee has an average equal to that salary, which can look inflated in a dashboard. Show the count next to it.',
    },
    {
      id: 'd-011',
      title: 'Standard deviation and variance',
      purpose: 'Measure how spread out a value is inside each group.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Engineering', 85000), (2, 'Engineering', 45000),
     (3, 'Sales', 62000), (4, 'Sales', 70000)],
    ['id', 'department', 'salary'],
)

df.groupBy('department').agg(
    F.round(F.stddev('salary'), 2).alias('stddev_salary'),
    F.round(F.variance('salary'), 2).alias('variance_salary'),
).orderBy('department').show()`,
      input: `id | department  | salary
1  | Engineering | 85000
2  | Engineering | 45000
3  | Sales       | 62000
4  | Sales       | 70000`,
      output: `+-----------+-------------+---------------+
| department|stddev_salary|variance_salary|
+-----------+-------------+---------------+
|Engineering|     28284.27|          8.0E8|
|      Sales|      5656.85|          3.2E7|
+-----------+-------------+---------------+`,
      explanation:
        'stddev and variance summarize dispersion. A large standard deviation means salaries in that group are far from their average.',
      useCase:
        'Flagging teams with unusually uneven compensation before a review.',
      tip: 'A group with a single row has no sample deviation and returns null, not 0.',
    },
    {
      id: 'd-012',
      title: 'Approximate percentiles',
      purpose: 'Get the median and quartiles of a column cheaply.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 45000), (2, 50000), (3, 62000), (4, 70000), (5, 85000), (6, 95000)],
    ['id', 'salary'],
)

df.agg(
    F.percentile_approx('salary', 0.5).alias('median'),
    F.percentile_approx('salary', [0.25, 0.75]).alias('quartiles'),
).show()`,
      input: `id | salary
1  | 45000
2  | 50000
3  | 62000
4  | 70000
5  | 85000
6  | 95000`,
      output: `+------+--------------+
|median|     quartiles|
+------+--------------+
| 62000|[50000, 85000]|
+------+--------------+`,
      explanation:
        'percentile_approx estimates a percentile without sorting all values exactly. Passing a list returns an array of percentiles in one column.',
      useCase:
        'Finding the median order value or the 95th percentile of response times in a large log.',
      tip: 'It is approximate, controlled by an accuracy parameter. Use the exact percentile for small data where precision matters.',
    },
    {
      id: 'd-013',
      title: 'Filter groups after aggregation',
      purpose: 'Keep only groups that satisfy a condition, like SQL HAVING.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [(1, 'Engineering', 85000), (2, 'Engineering', 45000),
     (3, 'Sales', 62000), (4, 'HR', 70000)],
    ['id', 'department', 'salary'],
)

dept_stats = df.groupBy('department').agg(
    F.count('*').alias('headcount'),
    F.sum('salary').alias('total_salary'),
)
dept_stats.filter(F.col('headcount') >= 2).orderBy('department').show()`,
      input: `id | department  | salary
1  | Engineering | 85000
2  | Engineering | 45000
3  | Sales       | 62000
4  | HR          | 70000`,
      output: `+-----------+---------+------------+
| department|headcount|total_salary|
+-----------+---------+------------+
|Engineering|        2|      130000|
+-----------+---------+------------+`,
      explanation:
        'SQL HAVING filters groups, and in Spark you do it by filtering the aggregated DataFrame. The filter runs after the shuffle.',
      useCase:
        'Keeping only departments with at least two employees in a staffing report.',
      tip: 'Filtering rows before groupBy reduces the shuffle size. Filtering groups after is only for conditions on the aggregate itself.',
    },
    {
      id: 'd-014',
      title: 'Collect values per group',
      purpose: 'Gather rows of a group into sorted arrays.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Engineering', 'Alice', 'Berlin'), ('Engineering', 'Cara', 'Paris'),
     ('Sales', 'Bob', 'Berlin')],
    ['department', 'name', 'city'],
)

df.groupBy('department').agg(
    F.sort_array(F.collect_list('name')).alias('names'),
    F.sort_array(F.collect_set('city')).alias('cities'),
).orderBy('department').show()`,
      input: `department  | name  | city
Engineering | Alice | Berlin
Engineering | Cara  | Paris
Sales       | Bob   | Berlin`,
      output: `+-----------+-------------+---------------+
| department|        names|         cities|
+-----------+-------------+---------------+
|Engineering|[Alice, Cara]|[Berlin, Paris]|
|      Sales|        [Bob]|       [Berlin]|
+-----------+-------------+---------------+`,
      explanation:
        'collect_list keeps every value including repeats, collect_set removes duplicates. sort_array makes the output order stable.',
      useCase:
        'Producing a "tags" column per product or a list of members per team.',
      tip: 'These aggregates put all values of a group in one executor\'s memory. A skewed key with millions of rows can crash the task.',
    },
    {
      id: 'd-015',
      title: 'Rank groups by an aggregate',
      purpose: 'Sort aggregated results to find the top group.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Engineering', 85000), ('Engineering', 45000), ('Sales', 62000), ('Sales', 70000), ('HR', 40000)],
    ['department', 'salary'],
)

df.groupBy('department').agg(
    F.sum('salary').alias('total_salary'),
).orderBy(F.col('total_salary').desc()).show()`,
      input: `department  | salary
Engineering | 85000
Engineering | 45000
Sales       | 62000
Sales       | 70000
HR          | 40000`,
      output: `+-----------+------------+
| department|total_salary|
+-----------+------------+
|      Sales|      132000|
|Engineering|      130000|
|         HR|       40000|
+-----------+------------+`,
      explanation:
        'After aggregating, sort by the new metric column to rank the groups. orderBy on the aggregated DataFrame is cheap because there is one row per group.',
      useCase:
        'Finding the top spending customers or the busiest regions.',
      tip: 'Sort after aggregation, not before: sorting the raw rows first wastes a shuffle on data that is about to be compressed.',
    },
    {
      id: 'd-016',
      title: 'Aggregate with SQL expressions',
      purpose: 'Use expr inside agg for SQL-style metrics.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F`,
      code: `df = spark.createDataFrame(
    [('Engineering', 85000), ('Engineering', 45000), ('Sales', 62000), ('Sales', 70000)],
    ['department', 'salary'],
)

df.groupBy('department').agg(
    F.expr('round(avg(salary), 2) as avg_salary'),
    F.expr('count(*) as headcount'),
    F.expr('max(salary) - min(salary) as salary_spread'),
).orderBy('department').show()`,
      input: `department  | salary
Engineering | 85000
Engineering | 45000
Sales       | 62000
Sales       | 70000`,
      output: `+-----------+----------+---------+-------------+
| department|avg_salary|headcount|salary_spread|
+-----------+----------+---------+-------------+
|Engineering|   65000.0|        2|        40000|
|      Sales|   66000.0|        2|         8000|
+-----------+----------+---------+-------------+`,
      explanation:
        'expr lets you write the aggregate in SQL while keeping the groupBy in the DataFrame API. Multiple metrics can be combined in a single string.',
      useCase:
        'Porting an existing SQL report to PySpark without rewriting every metric as a function call.',
      tip: 'One expr string can hide several metrics, which makes errors harder to trace. Prefer explicit F functions in code other people maintain.',
    },
  ],
};
