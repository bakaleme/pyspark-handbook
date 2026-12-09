export default {
  category: 'G',
  name: 'Date and Time',
  examples: [
    {
      id: 'g-001',
      title: 'to_date: parse strings into dates',
      purpose: 'Convert a string column into a real DateType column.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame(
    [('2024-01-15',), ('2024-02-29',), ('2024-12-31',)],
    ['order_date'],
)

result = df.select('order_date', F.to_date('order_date').alias('parsed_date'))
result.show()
result.printSchema()`,
      input: `order_date (string)
2024-01-15
2024-02-29
2024-12-31`,
      output: `+----------+-----------+
|order_date|parsed_date|
+----------+-----------+
|2024-01-15| 2024-01-15|
|2024-02-29| 2024-02-29|
|2024-12-31| 2024-12-31|
+----------+-----------+

root
 |-- order_date: string (nullable = true)
 |-- parsed_date: date (nullable = true)`,
      explanation: 'to_date reads the ISO format yyyy-MM-dd by default and returns a date. The schema changes from string to date, which enables date arithmetic.',
      useCase: 'Turning CSV date strings into typed columns before filtering or joining on dates.',
      tip: 'With a non-ISO format, pass it explicitly: to_date("order_date", "dd/MM/yyyy"). Without it you silently get null.',
    },
    {
      id: 'g-002',
      title: 'to_timestamp: parse date and time',
      purpose: 'Convert a string with date and time into a TimestampType column.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame(
    [('2024-01-15 10:30:00',), ('2024-01-15 23:59:59',)],
    ['event_time'],
)

result = df.select('event_time', F.to_timestamp('event_time').alias('ts'))
result.show(truncate=False)
result.printSchema()`,
      input: `event_time (string)
2024-01-15 10:30:00
2024-01-15 23:59:59`,
      output: `+-------------------+-------------------+
|event_time         |ts                 |
+-------------------+-------------------+
|2024-01-15 10:30:00|2024-01-15 10:30:00|
|2024-01-15 23:59:59|2024-01-15 23:59:59|
+-------------------+-------------------+

root
 |-- event_time: string (nullable = true)
 |-- ts: timestamp (nullable = true)`,
      explanation: 'to_timestamp parses the default yyyy-MM-dd HH:mm:ss format into a timestamp with date and time. Use it whenever seconds matter.',
      useCase: 'Parsing event logs and API payloads before windowing by time.',
      tip: 'Timestamps have no time zone in the display. If your source is UTC and readers expect local time, convert explicitly and document it.',
    },
    {
      id: 'g-003',
      title: 'current_date: today at query time',
      purpose: 'Add today\'s date and compute elapsed days.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `customers = spark.createDataFrame(
    [(101, 'Alice', '2023-11-02'), (102, 'Bob', '2024-01-05')],
    ['customer_id', 'name', 'signup_date'],
)

result = (
    customers.withColumn('today', F.current_date())
    .withColumn('days_since_signup', F.datediff('today', F.to_date('signup_date')))
)
result.show()`,
      input: `customers
101, Alice, 2023-11-02
102, Bob,   2024-01-05
(today is 2026-12-07 when this output was recorded)`,
      output: `+-----------+-----+-----------+----------+-----------------+
|customer_id| name|signup_date|     today|days_since_signup|
+-----------+-----+-----------+----------+-----------------+
|        101|Alice| 2023-11-02|2026-12-07|             1131|
|        102|  Bob| 2024-01-05|2026-12-07|             1067|
+-----------+-----+-----------+----------+-----------------+`,
      explanation: 'current_date returns the date of the driver machine when the query runs, so the output changes every day.',
      useCase: 'Recency filters such as "active in the last 30 days" and age calculations.',
      tip: 'current_date is evaluated once per query, so every row sees the same value. For tests, replace it with a fixed date literal.',
    },
    {
      id: 'g-004',
      title: 'current_timestamp: now at query time',
      purpose: 'Stamp rows with the current date and time.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame([(1, 'created')], ['id', 'note'])

result = df.select(
    'id',
    F.current_timestamp().alias('now'),
    F.current_date().alias('today'),
)
result.show(truncate=False)`,
      input: `df
1, created
(the run happened on 2026-12-07 around 20:56)`,
      output: `+---+--------------------------+----------+
|id |now                       |today     |
+---+--------------------------+----------+
|1  |2026-12-07 21:15:16.077229|2026-12-07|
+---+--------------------------+----------+`,
      explanation: 'current_timestamp returns the moment the query executes, with time down to seconds (or microseconds). Like current_date, it is the same for all rows.',
      useCase: 'Audit columns such as loaded_at or updated_at on warehouse tables.',
      tip: 'Do not use current_timestamp as a window key while debugging: every run produces different values and breaks comparisons.',
    },
    {
      id: 'g-005',
      title: 'date_format: format dates as text',
      purpose: 'Render a date in custom patterns for reports and file names.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [(1, '2024-01-15'), (2, '2024-07-04'), (3, '2024-12-31')],
    ['order_id', 'order_date'],
)

parsed = orders.withColumn('order_date', F.to_date('order_date'))
result = parsed.select(
    'order_date',
    F.date_format('order_date', 'dd/MM/yyyy').alias('day_first'),
    F.date_format('order_date', 'EEEE, MMMM d yyyy').alias('long_form'),
    F.date_format('order_date', 'yyyy-MM').alias('month_bucket'),
)
result.show(truncate=False)`,
      input: `orders
1, 2024-01-15
2, 2024-07-04
3, 2024-12-31`,
      output: `+----------+----------+-------------------------+------------+
|order_date|day_first |long_form                |month_bucket|
+----------+----------+-------------------------+------------+
|2024-01-15|15/01/2024|Monday, January 15 2024  |2024-01     |
|2024-07-04|04/07/2024|Thursday, July 4 2024    |2024-07     |
|2024-12-31|31/12/2024|Tuesday, December 31 2024|2024-12     |
+----------+----------+-------------------------+------------+`,
      explanation: 'date_format converts a date or timestamp to a string using Java date patterns: yyyy is the year, MM the month, dd the day, EEEE the weekday name.',
      useCase: 'Monthly report labels, partition folder names, and human-readable exports.',
      tip: 'The result is a string, so it sorts lexicographically. yyyy-MM sorts correctly; dd/MM/yyyy does not.',
    },
    {
      id: 'g-006',
      title: 'datediff: days between two dates',
      purpose: 'Measure how many days pass between a signup and an order.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-02-01'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [(101, 'Alice', 'Paris', '2023-11-02'), (102, 'Bob', 'Lyon', '2024-01-05')],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = (
    orders.join(customers, on='customer_id')
    .withColumn(
        'days_to_order',
        F.datediff(F.to_date('order_date'), F.to_date('signup_date')),
    )
)
(
    result.select('order_id', 'customer_id', 'signup_date', 'order_date', 'days_to_order')
    .orderBy('order_id')
    .show()
)`,
      input: `orders
1, 101, 2024-01-15
2, 102, 2024-02-01

customers
101, Alice, 2023-11-02
102, Bob,   2024-01-05`,
      output: `+--------+-----------+-----------+----------+-------------+
|order_id|customer_id|signup_date|order_date|days_to_order|
+--------+-----------+-----------+----------+-------------+
|       1|        101| 2023-11-02|2024-01-15|           74|
|       2|        102| 2024-01-05|2024-02-01|           27|
+--------+-----------+-----------+----------+-------------+`,
      explanation: 'datediff(end, start) returns the number of days from start to end. The result is an integer and can be negative if the dates are swapped.',
      useCase: 'Customer activation time, shipping delay, or days since last login.',
      tip: 'datediff counts date boundaries, not 24-hour periods: it truncates both sides to dates first.',
    },
    {
      id: 'g-007',
      title: 'months_between: months between dates',
      purpose: 'Express the distance between two dates in fractional months.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-02-01'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [(101, 'Alice', 'Paris', '2023-11-02'), (102, 'Bob', 'Lyon', '2024-01-05')],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = (
    orders.join(customers, on='customer_id')
    .withColumn(
        'months_since_signup',
        F.round(F.months_between(F.to_date('order_date'), F.to_date('signup_date')), 2),
    )
)
(
    result.select('order_id', 'customer_id', 'signup_date', 'order_date', 'months_since_signup')
    .orderBy('order_id')
    .show()
)`,
      input: `orders
1, 101, 2024-01-15
2, 102, 2024-02-01

customers
101, Alice, 2023-11-02
102, Bob,   2024-01-05`,
      output: `+--------+-----------+-----------+----------+-------------------+
|order_id|customer_id|signup_date|order_date|months_since_signup|
+--------+-----------+-----------+----------+-------------------+
|       1|        101| 2023-11-02|2024-01-15|               2.42|
|       2|        102| 2024-01-05|2024-02-01|               0.87|
+--------+-----------+-----------+----------+-------------------+`,
      explanation: 'months_between(end, start) returns a double: whole months plus the fraction of the last month. Round it when you display it.',
      useCase: 'Customer tenure, subscription age, or loan duration in months.',
      tip: 'The fraction assumes a 31-day month, so it is approximate. For exact billing periods, use datediff and your own day-count rule.',
    },
    {
      id: 'g-008',
      title: 'date_add: add days to a date',
      purpose: 'Compute a date N days after another date.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-02-27'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

result = orders.withColumn(
    'expected_delivery', F.date_add(F.to_date('order_date'), 7)
)
result.select('order_id', 'order_date', 'expected_delivery').show()`,
      input: `orders
1, 2024-01-15
2, 2024-02-27`,
      output: `+--------+----------+-----------------+
|order_id|order_date|expected_delivery|
+--------+----------+-----------------+
|       1|2024-01-15|       2024-01-22|
|       2|2024-02-27|       2024-03-05|
+--------+----------+-----------------+`,
      explanation: 'date_add shifts a date forward by the given number of days and handles month and year boundaries. 2024-02-27 + 7 crosses into March, and 2024 is a leap year.',
      useCase: 'SLA deadlines, expected delivery dates, and trial end dates.',
      tip: 'A negative number is allowed and behaves like date_sub. For months or years use add_months instead, since months have different lengths.',
    },
    {
      id: 'g-009',
      title: 'date_sub: subtract days from a date',
      purpose: 'Compute a date N days before another date.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-03-01'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

result = orders.withColumn(
    'reminder_date', F.date_sub(F.to_date('order_date'), 3)
)
result.select('order_id', 'order_date', 'reminder_date').show()`,
      input: `orders
1, 2024-01-15
2, 2024-03-01`,
      output: `+--------+----------+-------------+
|order_id|order_date|reminder_date|
+--------+----------+-------------+
|       1|2024-01-15|   2024-01-12|
|       2|2024-03-01|   2024-02-27|
+--------+----------+-------------+`,
      explanation: 'date_sub moves a date backward by the given number of days. 2024-03-01 minus 3 days lands in February.',
      useCase: 'Reminder dates, lookback windows, and cutoff dates for incremental loads.',
      tip: 'For "the day before", date_sub(d, 1) is clearer than date_add(d, -1), though both work.',
    },
    {
      id: 'g-010',
      title: 'add_months: add calendar months',
      purpose: 'Shift a date by whole months, with month-end clamping.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `customers = spark.createDataFrame(
    [
        (101, 'Alice', '2024-01-31'),
        (102, 'Bob', '2024-02-29'),
        (103, 'Cara', '2024-01-15'),
    ],
    ['customer_id', 'name', 'signup_date'],
)

result = customers.withColumn(
    'renewal_date', F.add_months(F.to_date('signup_date'), 1)
)
result.show()`,
      input: `customers
101, Alice, 2024-01-31
102, Bob,   2024-02-29
103, Cara,  2024-01-15`,
      output: `+-----------+-----+-----------+------------+
|customer_id| name|signup_date|renewal_date|
+-----------+-----+-----------+------------+
|        101|Alice| 2024-01-31|  2024-02-29|
|        102|  Bob| 2024-02-29|  2024-03-29|
|        103| Cara| 2024-01-15|  2024-02-15|
+-----------+-----+-----------+------------+`,
      explanation: 'add_months(2024-01-31, 1) is 2024-02-29, not March 2: the day is clamped to the last day of the target month. A negative count goes back in time.',
      useCase: 'Subscription renewals, monthly billing cycles, and rolling 3-month windows.',
      tip: 'Clamping can create duplicates when grouping by renewal month. Decide explicitly whether you want the last day or the first day of the month.',
    },
    {
      id: 'g-011',
      title: 'Extract year, month and day',
      purpose: 'Pull date parts into separate columns for grouping.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 250.0, '2024-01-15'),
        (2, 120.0, '2024-01-20'),
        (3, 90.0, '2025-03-01'),
    ],
    ['order_id', 'amount', 'order_date'],
)

parsed = orders.withColumn('order_date', F.to_date('order_date'))
result = parsed.select(
    'order_date',
    F.year('order_date').alias('year'),
    F.month('order_date').alias('month'),
    F.dayofmonth('order_date').alias('day'),
)
result.show()`,
      input: `orders
1, 250.0, 2024-01-15
2, 120.0, 2024-01-20
3,  90.0, 2025-03-01`,
      output: `+----------+----+-----+---+
|order_date|year|month|day|
+----------+----+-----+---+
|2024-01-15|2024|    1| 15|
|2024-01-20|2024|    1| 20|
|2025-03-01|2025|    3|  1|
+----------+----+-----+---+`,
      explanation: 'year, month and dayofmonth return integers you can group by, filter on, or combine with concat.',
      useCase: 'Building year/month partition columns and calendar dimensions.',
      tip: 'For grouping by month, date_trunc keeps a real date column and sorts correctly. Extracting integers loses the day.',
    },
    {
      id: 'g-012',
      title: 'Filter a date range',
      purpose: 'Keep orders inside a start and end date, inclusively.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 250.0, '2024-01-10'),
        (2, 120.0, '2024-01-15'),
        (3, 90.0, '2024-02-15'),
        (4, 300.0, '2024-02-16'),
    ],
    ['order_id', 'amount', 'order_date'],
)

start_date, end_date = '2024-01-15', '2024-02-15'
result = orders.filter(F.to_date('order_date').between(start_date, end_date))
result.orderBy('order_date').show()`,
      input: `orders
1, 250.0, 2024-01-10
2, 120.0, 2024-01-15
3,  90.0, 2024-02-15
4, 300.0, 2024-02-16

range: 2024-01-15 to 2024-02-15`,
      output: `+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|       2| 120.0|2024-01-15|
|       3|  90.0|2024-02-15|
+--------+------+----------+`,
      explanation: 'between is inclusive on both ends, so rows dated exactly 2024-01-15 and 2024-02-15 are kept. The string bounds are cast to dates for comparison.',
      useCase: 'Monthly extracts and incremental windows such as "all orders since the last run".',
      tip: 'For a half-open window (>= start, < next day) use the explicit comparisons. It avoids off-by-one gaps when the column is a timestamp.',
    },
    {
      id: 'g-013',
      title: 'date_trunc: bucket dates',
      purpose: 'Truncate a date to its month so rows can be aggregated per period.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 250.0, '2024-01-15'),
        (2, 120.0, '2024-01-20'),
        (3, 90.0, '2024-02-05'),
        (4, 300.0, '2024-03-01'),
    ],
    ['order_id', 'amount', 'order_date'],
)

result = (
    orders.withColumn(
        'month', F.date_trunc('month', F.to_date('order_date')).cast('date')
    )
    .groupBy('month')
    .agg(F.sum('amount').alias('revenue'))
    .orderBy('month')
)
result.show()`,
      input: `orders
1, 250.0, 2024-01-15
2, 120.0, 2024-01-20
3,  90.0, 2024-02-05
4, 300.0, 2024-03-01`,
      output: `+----------+-------+
|     month|revenue|
+----------+-------+
|2024-01-01|  370.0|
|2024-02-01|   90.0|
|2024-03-01|  300.0|
+----------+-------+`,
      explanation: 'date_trunc("month", d) returns the first moment of that month. Casting to date removes the time part, then groupBy sums each month.',
      useCase: 'Monthly KPIs, cohort buckets, and partition values for writes.',
      tip: 'date_trunc accepts year, month, week, day, hour and more. It returns a timestamp, so cast to date if you want a clean date column.',
    },
    {
      id: 'g-014',
      title: 'Parse mixed date formats safely',
      purpose: 'Try several date formats and fall back to null for bad values.',
      difficulty: 'Advanced',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame(
    [('2024-01-15',), ('15/01/2024',), ('2024-13-40',), ('not a date',)],
    ['raw_date'],
)

result = df.withColumn(
    'parsed',
    F.coalesce(
        F.try_to_date('raw_date', 'yyyy-MM-dd'),
        F.try_to_date('raw_date', 'dd/MM/yyyy'),
    ),
)
result.show()`,
      input: `raw_date
2024-01-15
15/01/2024
2024-13-40
not a date`,
      output: `+----------+----------+
|  raw_date|    parsed|
+----------+----------+
|2024-01-15|2024-01-15|
|15/01/2024|2024-01-15|
|2024-13-40|      NULL|
|not a date|      NULL|
+----------+----------+`,
      explanation: 'try_to_date returns null instead of raising on bad input, so coalesce can try each format in turn. The two valid rows parse, the invalid ones become null.',
      useCase: 'Cleaning CSV exports where dates come from several systems.',
      tip: 'Under ANSI mode (the default in Spark 4) plain to_date can raise on malformed input. Use try_to_date when bad data is expected.',
    },
  ],
};
