export default {
  category: 'F',
  name: 'Window Functions',
  examples: [
    {
      id: 'f-001',
      title: 'row_number: number rows inside a group',
      purpose: 'Give every row a unique, sequential number within a partition.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 100000, 'Paris'),
        (3, 'Cara', 'Marketing', 90000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
        (5, 'Eve', 'Sales', 85000, 'Paris'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department').orderBy(F.desc('salary'), F.asc('id'))
result = employees.withColumn('row_number', F.row_number().over(w))
result.orderBy('department', 'row_number').show()`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Engineering, 100000, Paris
3, Cara,  Marketing,    90000, Lyon
4, Dan,   Marketing,    95000, Lyon
5, Eve,   Sales,        85000, Paris`,
      output: `+---+-----+-----------+------+-----+----------+
| id| name| department|salary| city|row_number|
+---+-----+-----------+------+-----+----------+
|  1|Alice|Engineering|120000|Paris|         1|
|  2|  Bob|Engineering|100000|Paris|         2|
|  4|  Dan|  Marketing| 95000| Lyon|         1|
|  3| Cara|  Marketing| 90000| Lyon|         2|
|  5|  Eve|      Sales| 85000|Paris|         1|
+---+-----+-----------+------+-----+----------+`,
      explanation: 'partitionBy restarts the numbering per department and orderBy decides who is first. row_number always returns unique numbers, even for tied salaries.',
      useCase: 'Numbering events per user, or picking exactly one row per key later with filter("row_number = 1").',
      tip: 'Add a tie-breaker such as id to orderBy. Without one, tied rows get arbitrary numbers that can change between runs.',
    },
    {
      id: 'f-002',
      title: 'rank: rank rows with gaps for ties',
      purpose: 'Rank rows inside a group, giving tied rows the same rank and skipping the next numbers.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 120000, 'Paris'),
        (3, 'Cara', 'Engineering', 100000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department').orderBy(F.desc('salary'))
result = employees.withColumn('rank', F.rank().over(w))
result.orderBy('department', 'rank', 'id').show()`,
      input: `employees
1, Alice, Engineering, 120000
2, Bob,   Engineering, 120000
3, Cara,  Engineering, 100000
4, Dan,   Marketing,    95000`,
      output: `+---+-----+-----------+------+-----+----+
| id| name| department|salary| city|rank|
+---+-----+-----------+------+-----+----+
|  1|Alice|Engineering|120000|Paris|   1|
|  2|  Bob|Engineering|120000|Paris|   1|
|  3| Cara|Engineering|100000| Lyon|   3|
|  4|  Dan|  Marketing| 95000| Lyon|   1|
+---+-----+-----------+------+-----+----+`,
      explanation: 'Both 120000 salaries share rank 1, so the next salary gets rank 3. rank counts ties as occupied positions.',
      useCase: 'Leaderboards and top-N lists where ties should share a place.',
      tip: 'rank can skip numbers (1, 1, 3). Use dense_rank when you need consecutive ranks (1, 1, 2).',
    },
    {
      id: 'f-003',
      title: 'dense_rank vs rank',
      purpose: 'Rank rows with ties but without gaps, and see the difference from rank.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 120000, 'Paris'),
        (3, 'Cara', 'Engineering', 100000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department').orderBy(F.desc('salary'))
result = (
    employees.withColumn('rank', F.rank().over(w))
    .withColumn('dense_rank', F.dense_rank().over(w))
)
result.orderBy('department', 'rank', 'id').show()`,
      input: `employees
1, Alice, Engineering, 120000
2, Bob,   Engineering, 120000
3, Cara,  Engineering, 100000
4, Dan,   Marketing,    95000`,
      output: `+---+-----+-----------+------+-----+----+----------+
| id| name| department|salary| city|rank|dense_rank|
+---+-----+-----------+------+-----+----+----------+
|  1|Alice|Engineering|120000|Paris|   1|         1|
|  2|  Bob|Engineering|120000|Paris|   1|         1|
|  3| Cara|Engineering|100000| Lyon|   3|         2|
|  4|  Dan|  Marketing| 95000| Lyon|   1|         1|
+---+-----+-----------+------+-----+----+----------+`,
      explanation: 'dense_rank gives 1, 1, 2 where rank gives 1, 1, 3. Ties share a value in both, but dense_rank has no gaps.',
      useCase: 'Finding the top 3 distinct salary levels per department, where skipped ranks would wrongly cut the list.',
      tip: 'Remember the trio: row_number is unique, rank skips after ties, dense_rank never skips.',
    },
    {
      id: 'f-004',
      title: 'lag: look at the previous row',
      purpose: 'Read a value from the previous row in the same partition.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `transactions = spark.createDataFrame(
    [
        (1, 101, 250.0, '2024-01-15 10:30:00', 'completed'),
        (2, 101, 120.0, '2024-01-18 09:10:00', 'completed'),
        (3, 102, 400.0, '2024-01-16 14:45:00', 'completed'),
        (4, 102, 90.0, '2024-01-20 11:05:00', 'failed'),
    ],
    ['txn_id', 'customer_id', 'amount', 'txn_time', 'status'],
)

w = Window.partitionBy('customer_id').orderBy('txn_time')
result = transactions.withColumn('previous_amount', F.lag('amount').over(w))
result.orderBy('customer_id', 'txn_time').show()`,
      input: `transactions
1, 101, 250.0, 2024-01-15 10:30:00, completed
2, 101, 120.0, 2024-01-18 09:10:00, completed
3, 102, 400.0, 2024-01-16 14:45:00, completed
4, 102,  90.0, 2024-01-20 11:05:00, failed`,
      output: `+------+-----------+------+-------------------+---------+---------------+
|txn_id|customer_id|amount|           txn_time|   status|previous_amount|
+------+-----------+------+-------------------+---------+---------------+
|     1|        101| 250.0|2024-01-15 10:30:00|completed|           NULL|
|     2|        101| 120.0|2024-01-18 09:10:00|completed|          250.0|
|     3|        102| 400.0|2024-01-16 14:45:00|completed|           NULL|
|     4|        102|  90.0|2024-01-20 11:05:00|   failed|          400.0|
+------+-----------+------+-------------------+---------+---------------+`,
      explanation: 'lag reads the amount of the previous row within each customer, ordered by time. The first row of each partition has no previous row, so it gets null.',
      useCase: 'Comparing a transaction with the customer\'s previous one, or computing deltas between consecutive events.',
      tip: 'lag(amount, 2) looks two rows back, and lag(amount, 1, 0.0) replaces the null with a default.',
    },
    {
      id: 'f-005',
      title: 'lead: look at the next row',
      purpose: 'Read a value from the next row in the same partition.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `transactions = spark.createDataFrame(
    [
        (1, 101, 250.0, '2024-01-15 10:30:00', 'completed'),
        (2, 101, 120.0, '2024-01-18 09:10:00', 'completed'),
        (3, 102, 400.0, '2024-01-16 14:45:00', 'completed'),
        (4, 102, 90.0, '2024-01-20 11:05:00', 'failed'),
    ],
    ['txn_id', 'customer_id', 'amount', 'txn_time', 'status'],
)

w = Window.partitionBy('customer_id').orderBy('txn_time')
result = transactions.withColumn('next_amount', F.lead('amount').over(w))
result.orderBy('customer_id', 'txn_time').show()`,
      input: `transactions
1, 101, 250.0, 2024-01-15 10:30:00, completed
2, 101, 120.0, 2024-01-18 09:10:00, completed
3, 102, 400.0, 2024-01-16 14:45:00, completed
4, 102,  90.0, 2024-01-20 11:05:00, failed`,
      output: `+------+-----------+------+-------------------+---------+-----------+
|txn_id|customer_id|amount|           txn_time|   status|next_amount|
+------+-----------+------+-------------------+---------+-----------+
|     1|        101| 250.0|2024-01-15 10:30:00|completed|      120.0|
|     2|        101| 120.0|2024-01-18 09:10:00|completed|       NULL|
|     3|        102| 400.0|2024-01-16 14:45:00|completed|       90.0|
|     4|        102|  90.0|2024-01-20 11:05:00|   failed|       NULL|
+------+-----------+------+-------------------+---------+-----------+`,
      explanation: 'lead is lag in reverse: it reads the next row. The last row of each customer gets null because nothing follows it.',
      useCase: 'Computing time until the next event, or comparing a record with the following version of it.',
      tip: 'Both lag and lead require a deterministic orderBy. Ties make "previous" and "next" ambiguous.',
    },
    {
      id: 'f-006',
      title: 'Running sum over a window',
      purpose: 'Accumulate a value from the start of the partition to the current row.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 101, 90.0, 'pending', '2024-01-17'),
        (4, 103, 300.0, 'completed', '2024-01-18'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

w = Window.orderBy('order_date', 'order_id').rowsBetween(
    Window.unboundedPreceding, Window.currentRow
)
result = orders.withColumn('running_total', F.sum('amount').over(w))
result.select('order_id', 'order_date', 'amount', 'running_total').show()`,
      input: `orders
1, 101, 250.0, 2024-01-15
2, 102, 120.0, 2024-01-16
3, 101,  90.0, 2024-01-17
4, 103, 300.0, 2024-01-18`,
      output: `+--------+----------+------+-------------+
|order_id|order_date|amount|running_total|
+--------+----------+------+-------------+
|       1|2024-01-15| 250.0|        250.0|
|       2|2024-01-16| 120.0|        370.0|
|       3|2024-01-17|  90.0|        460.0|
|       4|2024-01-18| 300.0|        760.0|
+--------+----------+------+-------------+`,
      explanation: 'rowsBetween(unboundedPreceding, currentRow) defines a frame from the first row to the current row, so sum accumulates. Without the frame, the default for an ordered window is the same range, but being explicit is safer.',
      useCase: 'Cumulative revenue, running balance, or cumulative distinct users.',
      tip: 'This window has no partitionBy, so all data moves to one partition. For big tables, partition by an entity (customer, account) to keep the running total parallel.',
    },
    {
      id: 'f-007',
      title: 'Moving average',
      purpose: 'Average the current row and the two previous rows.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 101, 90.0, 'pending', '2024-01-17'),
        (4, 103, 300.0, 'completed', '2024-01-18'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

w = Window.orderBy('order_date', 'order_id').rowsBetween(-2, 0)
result = orders.withColumn('moving_avg_3', F.round(F.avg('amount').over(w), 2))
result.select('order_id', 'order_date', 'amount', 'moving_avg_3').show()`,
      input: `orders
1, 250.0, 2024-01-15
2, 120.0, 2024-01-16
3,  90.0, 2024-01-17
4, 300.0, 2024-01-18`,
      output: `+--------+----------+------+------------+
|order_id|order_date|amount|moving_avg_3|
+--------+----------+------+------------+
|       1|2024-01-15| 250.0|       250.0|
|       2|2024-01-16| 120.0|       185.0|
|       3|2024-01-17|  90.0|      153.33|
|       4|2024-01-18| 300.0|       170.0|
+--------+----------+------+------------+`,
      explanation: 'rowsBetween(-2, 0) means two rows before the current one plus the current one. Early rows average fewer values: row 1 is just 250.0.',
      useCase: 'Smoothing noisy daily metrics such as revenue or latency into a short moving average.',
      tip: 'This frame is by rows, not days. For a 3-day average with missing dates, aggregate per day first or use rangeBetween on a timestamp.',
    },
    {
      id: 'f-008',
      title: 'Top N per group',
      purpose: 'Keep the highest N rows of every group.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 100000, 'Paris'),
        (3, 'Cara', 'Engineering', 95000, 'Lyon'),
        (4, 'Dan', 'Marketing', 90000, 'Lyon'),
        (5, 'Eve', 'Marketing', 85000, 'Paris'),
        (6, 'Finn', 'Sales', 88000, 'Nice'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department').orderBy(F.desc('salary'), F.asc('id'))
top2 = (
    employees.withColumn('rn', F.row_number().over(w))
    .filter(F.col('rn') <= 2)
    .drop('rn')
    .orderBy('department', F.desc('salary'))
)
top2.show()`,
      input: `employees: 3 Engineering, 2 Marketing, 1 Sales
Engineering salaries: 120000, 100000, 95000
Marketing salaries: 90000, 85000`,
      output: `+---+-----+-----------+------+-----+
| id| name| department|salary| city|
+---+-----+-----------+------+-----+
|  1|Alice|Engineering|120000|Paris|
|  2|  Bob|Engineering|100000|Paris|
|  4|  Dan|  Marketing| 90000| Lyon|
|  5|  Eve|  Marketing| 85000|Paris|
|  6| Finn|      Sales| 88000| Nice|
+---+-----+-----------+------+-----+`,
      explanation: 'row_number numbers each department by salary, then the filter keeps numbers 1 and 2. Engineering loses its third employee.',
      useCase: 'Top 3 products per category, best 5 customers per region, latest 2 orders per user.',
      tip: 'Use rank instead of row_number when ties should all be kept: with row_number, tied rows are cut arbitrarily.',
    },
    {
      id: 'f-009',
      title: 'Latest record per customer',
      purpose: 'Pick the most recent transaction for each customer.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `transactions = spark.createDataFrame(
    [
        (1, 101, 250.0, '2024-01-15 10:30:00', 'completed'),
        (2, 101, 120.0, '2024-01-18 09:10:00', 'completed'),
        (3, 102, 400.0, '2024-01-16 14:45:00', 'completed'),
        (4, 102, 90.0, '2024-01-20 11:05:00', 'failed'),
    ],
    ['txn_id', 'customer_id', 'amount', 'txn_time', 'status'],
)

w = Window.partitionBy('customer_id').orderBy(F.desc('txn_time'))
latest = (
    transactions.withColumn('rn', F.row_number().over(w))
    .filter(F.col('rn') == 1)
    .drop('rn')
)
latest.orderBy('customer_id').show()`,
      input: `transactions
1, 101, 250.0, 2024-01-15 10:30:00
2, 101, 120.0, 2024-01-18 09:10:00
3, 102, 400.0, 2024-01-16 14:45:00
4, 102,  90.0, 2024-01-20 11:05:00`,
      output: `+------+-----------+------+-------------------+---------+
|txn_id|customer_id|amount|           txn_time|   status|
+------+-----------+------+-------------------+---------+
|     2|        101| 120.0|2024-01-18 09:10:00|completed|
|     4|        102|  90.0|2024-01-20 11:05:00|   failed|
+------+-----------+------+-------------------+---------+`,
      explanation: 'Ordering by time descending puts the newest row first in each customer partition, so rn = 1 is the latest. The other rows are filtered out.',
      useCase: 'Current customer state (latest address, latest status) and SCD-style "current record" tables.',
      tip: 'ISO timestamp strings sort correctly as text. If timestamps have mixed formats or time zones, cast to timestamp first.',
    },
    {
      id: 'f-010',
      title: 'Deduplicate with a window',
      purpose: 'Keep one row per key when duplicates differ in other columns.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `events = spark.createDataFrame(
    [
        (1, 'u1', '2024-01-15 10:00:00', 'click'),
        (1, 'u1', '2024-01-15 10:00:05', 'click'),
        (2, 'u2', '2024-01-15 10:01:00', 'view'),
        (3, 'u1', '2024-01-15 10:02:00', 'purchase'),
    ],
    ['event_id', 'user_id', 'event_time', 'event_type'],
)

w = Window.partitionBy('event_id').orderBy('event_time')
deduped = events.withColumn('rn', F.row_number().over(w)).filter('rn = 1').drop('rn')

print('Before:', events.count(), 'After:', deduped.count())
deduped.orderBy('event_id').show()`,
      input: `events
1, u1, 2024-01-15 10:00:00, click
1, u1, 2024-01-15 10:00:05, click   <- same event_id
2, u2, 2024-01-15 10:01:00, view
3, u1, 2024-01-15 10:02:00, purchase`,
      output: `Before: 4 After: 3
+--------+-------+-------------------+----------+
|event_id|user_id|         event_time|event_type|
+--------+-------+-------------------+----------+
|       1|     u1|2024-01-15 10:00:00|     click|
|       2|     u2|2024-01-15 10:01:00|      view|
|       3|     u1|2024-01-15 10:02:00|  purchase|
+--------+-------+-------------------+----------+`,
      explanation: 'Duplicates share an event_id but may have different times. Numbering by event_id and keeping rn = 1 selects the earliest row of each key.',
      useCase: 'Cleaning retried or double-delivered events before loading a table.',
      tip: 'If all columns are identical, dropDuplicates(["event_id"]) is simpler and faster. Use a window when you must choose among rows that differ (keep latest, keep non-null).',
    },
    {
      id: 'f-011',
      title: 'Window aggregate: total per partition',
      purpose: 'Add a group total to every row without collapsing the rows.',
      difficulty: 'Beginner',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 100000, 'Paris'),
        (3, 'Cara', 'Marketing', 90000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
        (5, 'Eve', 'Sales', 85000, 'Paris'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department')
result = (
    employees.withColumn('dept_total', F.sum('salary').over(w))
    .withColumn('pct_of_dept', F.round(F.col('salary') / F.col('dept_total') * 100, 1))
)
result.orderBy('department', F.desc('salary')).show()`,
      input: `employees
Engineering: 120000, 100000
Marketing:    95000,  90000
Sales:        85000`,
      output: `+---+-----+-----------+------+-----+----------+-----------+
| id| name| department|salary| city|dept_total|pct_of_dept|
+---+-----+-----------+------+-----+----------+-----------+
|  1|Alice|Engineering|120000|Paris|    220000|       54.5|
|  2|  Bob|Engineering|100000|Paris|    220000|       45.5|
|  4|  Dan|  Marketing| 95000| Lyon|    185000|       51.4|
|  3| Cara|  Marketing| 90000| Lyon|    185000|       48.6|
|  5|  Eve|      Sales| 85000|Paris|     85000|      100.0|
+---+-----+-----------+------+-----+----------+-----------+`,
      explanation: 'An aggregate over a window returns one value per row instead of one per group. Here each employee sees the total of their department and can compute a share.',
      useCase: 'Share of revenue per product within a category, or salary as a percentage of team cost.',
      tip: 'Use groupBy + agg and join back if you only need the total once. A window avoids the join but keeps the rows.',
    },
    {
      id: 'f-012',
      title: 'ntile: split rows into buckets',
      purpose: 'Divide ordered rows into a fixed number of roughly equal buckets.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 100000, 'Paris'),
        (3, 'Cara', 'Marketing', 90000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
        (5, 'Eve', 'Sales', 85000, 'Paris'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.orderBy(F.desc('salary'))
result = employees.withColumn('half', F.ntile(2).over(w))
result.orderBy('half', F.desc('salary')).show()`,
      input: `employees salaries: 120000, 100000, 95000, 90000, 85000`,
      output: `+---+-----+-----------+------+-----+----+
| id| name| department|salary| city|half|
+---+-----+-----------+------+-----+----+
|  1|Alice|Engineering|120000|Paris|   1|
|  2|  Bob|Engineering|100000|Paris|   1|
|  4|  Dan|  Marketing| 95000| Lyon|   1|
|  3| Cara|  Marketing| 90000| Lyon|   2|
|  5|  Eve|      Sales| 85000|Paris|   2|
+---+-----+-----------+------+-----+----+`,
      explanation: 'ntile(2) splits 5 rows into 2 buckets: the first gets 3 rows and the second gets 2, because the extra row goes to the earliest buckets. Order decides who lands where.',
      useCase: 'Splitting customers into deciles for A/B tests or segment reports.',
      tip: 'ntile distributes the remainder to the first buckets, so buckets differ by at most one row. Use it on sorted, deterministic order.',
    },
    {
      id: 'f-013',
      title: 'percent_rank and cume_dist',
      purpose: 'Express a row position as a fraction between 0 and 1.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 120000, 'Paris'),
        (3, 'Cara', 'Engineering', 100000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

w = Window.partitionBy('department').orderBy('salary')
result = employees.withColumn(
    'percent_rank', F.round(F.percent_rank().over(w), 3)
).withColumn('cume_dist', F.round(F.cume_dist().over(w), 3))
result.orderBy('department', 'salary', 'id').show()`,
      input: `employees
Engineering salaries: 100000, 120000, 120000
Marketing salary:     95000`,
      output: `+---+-----+-----------+------+-----+------------+---------+
| id| name| department|salary| city|percent_rank|cume_dist|
+---+-----+-----------+------+-----+------------+---------+
|  3| Cara|Engineering|100000| Lyon|         0.0|    0.333|
|  1|Alice|Engineering|120000|Paris|         0.5|      1.0|
|  2|  Bob|Engineering|120000|Paris|         0.5|      1.0|
|  4|  Dan|  Marketing| 95000| Lyon|         0.0|      1.0|
+---+-----+-----------+------+-----+------------+---------+`,
      explanation: 'percent_rank is (rank - 1) / (rows - 1): the lowest salary is 0.0. cume_dist is the share of rows at or below the current value: the lowest is 1/3 = 0.333.',
      useCase: 'Finding the 90th percentile of latency, or flagging the top 10% of spenders.',
      tip: 'For a percentile threshold, cume_dist >= 0.9 is usually what you want, not percent_rank, because cume_dist includes ties.',
    },
    {
      id: 'f-014',
      title: 'Month-over-month growth',
      purpose: 'Aggregate by month and compare each month with the previous one.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 100.0, 'completed', '2024-01-10'),
        (2, 102, 200.0, 'completed', '2024-01-20'),
        (3, 101, 150.0, 'completed', '2024-02-05'),
        (4, 103, 300.0, 'completed', '2024-02-18'),
        (5, 102, 120.0, 'completed', '2024-03-02'),
        (6, 101, 380.0, 'completed', '2024-03-25'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

monthly = orders.groupBy(
    F.date_format(F.to_date('order_date'), 'yyyy-MM').alias('month')
).agg(F.sum('amount').alias('revenue'))

w = Window.orderBy('month')
result = (
    monthly.withColumn('prev_revenue', F.lag('revenue').over(w))
    .withColumn(
        'mom_growth_pct',
        F.round((F.col('revenue') - F.col('prev_revenue')) / F.col('prev_revenue') * 100, 1),
    )
    .orderBy('month')
)
result.show()`,
      input: `orders: 6 rows over January, February and March 2024
January revenue:  300.0
February revenue: 450.0
March revenue:    500.0`,
      output: `+-------+-------+------------+--------------+
|  month|revenue|prev_revenue|mom_growth_pct|
+-------+-------+------------+--------------+
|2024-01|  300.0|        NULL|          NULL|
|2024-02|  450.0|       300.0|          50.0|
|2024-03|  500.0|       450.0|          11.1|
+-------+-------+------------+--------------+`,
      explanation: 'First aggregate to one row per month, then lag the revenue inside a window ordered by month. Growth is (current - previous) / previous * 100; the first month has no previous value, so it stays null.',
      useCase: 'Monthly revenue, active users, or churn reports with period-over-period growth.',
      tip: 'Aggregate before the window. Applying lag to raw orders would compare single orders, not months.',
    },
  ],
};
