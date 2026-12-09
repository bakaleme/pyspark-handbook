export default {
  category: 'M',
  name: 'Interview Problems',
  examples: [
    {
      id: 'm-001',
      title: 'Second-highest salary',
      purpose: 'Return the second-highest distinct salary without sorting the whole table by hand.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, "Ana", "Engineering", 120000),
        (2, "Bob", "Engineering", 100000),
        (3, "Cara", "Sales", 90000),
        (4, "Dan", "Sales", 90000),
        (5, "Eve", "Marketing", 85000),
    ],
    ["id", "name", "department", "salary"],
)

w = Window.orderBy(F.col("salary").desc())
ranked = employees.withColumn("rnk", F.dense_rank().over(w))
ranked.filter("rnk = 2").select("name", "salary").show()`,
      input: `id, name, department, salary
1, Ana, Engineering, 120000
2, Bob, Engineering, 100000
3, Cara, Sales, 90000
4, Dan, Sales, 90000
5, Eve, Marketing, 85000`,
      output: `+----+------+
|name|salary|
+----+------+
| Bob|100000|
+----+------+`,
      explanation: 'dense_rank numbers distinct salaries 1, 2, 3, so rank 2 is the second-highest value even when salaries tie. row_number would have returned one arbitrary row among ties.',
      useCase: 'A classic SQL screening question, and a real pattern for "the Nth best" reports.',
      tip: 'If ties should return everyone at that salary, use dense_rank or rank. If you need exactly one row, use row_number with a tie-breaker.'
    },
    {
      id: 'm-002',
      title: 'Latest record per customer',
      purpose: 'Keep only the most recent transaction for each customer.',
      difficulty: 'Interview',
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
      explanation: 'Partition by customer, sort each partition by time descending and keep row 1. This is the standard "latest row per key" pattern.',
      useCase: 'Current customer status, latest price, last known address.',
      tip: 'Without a tie-breaker on the timestamp the winner is arbitrary. Add the unique id to orderBy for reproducibility.'
    },
    {
      id: 'm-003',
      title: 'Remove duplicate records',
      purpose: 'Deduplicate full rows and keep the best row per id.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `raw = spark.createDataFrame(
    [(1, "Ana", 100), (1, "Ana", 100), (2, "Bob", 200), (2, "Bob", 250)],
    ["id", "name", "amount"],
)

print("raw rows:", raw.count())
print("after full-row dedup:", raw.dropDuplicates().count())

w = Window.partitionBy("id").orderBy(F.col("amount").desc())
latest = raw.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
latest.orderBy("id").show()`,
      input: `id, name, amount
1, Ana, 100
1, Ana, 100
2, Bob, 200
2, Bob, 250`,
      output: `raw rows: 4
after full-row dedup: 3
+---+----+------+
| id|name|amount|
+---+----+------+
|  1| Ana|   100|
|  2| Bob|   250|
+---+----+------+`,
      explanation: 'dropDuplicates() with no columns removes exact duplicate rows. A window with row_number lets you decide which row survives per key.',
      useCase: 'Cleaning retried or double-delivered records before loading.',
      tip: 'dropDuplicates(["id"]) removes the right count but keeps an arbitrary row. Use a window when the kept row matters.'
    },
    {
      id: 'm-004',
      title: 'Customers without orders',
      purpose: 'Find keys in one table that have no match in another.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F`,
      code: `customers = spark.createDataFrame(
    [(1, "Ana"), (2, "Bob"), (3, "Cara")], ["customer_id", "name"]
)
orders = spark.createDataFrame(
    [(10, 1, 50.0), (11, 1, 20.0), (12, 2, 100.0)],
    ["order_id", "customer_id", "amount"],
)

no_orders = customers.join(orders, "customer_id", "left_anti").orderBy("customer_id")
no_orders.show()`,
      input: `customers: 1 Ana, 2 Bob, 3 Cara
orders: customer_id 1 (twice), customer_id 2 (once)`,
      output: `+-----------+----+
|customer_id|name|
+-----------+----+
|          3|Cara|
+-----------+----+`,
      explanation: 'left_anti keeps only left rows with no matching right row. It never duplicates rows, unlike a left join followed by a null filter.',
      useCase: 'Churn candidates, orphan records, missing dimension keys.',
      tip: 'A left join + isNull filter gives the same answer but is easier to get wrong when the right table has duplicates.'
    },
    {
      id: 'm-005',
      title: 'Duplicate transactions',
      purpose: 'Find repeated transaction ids and keep one clean copy of each.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `txns = spark.createDataFrame(
    [
        (1001, 1, 50.0, "2024-01-01 10:00:00"),
        (1001, 1, 50.0, "2024-01-01 10:00:00"),
        (1002, 2, 20.0, "2024-01-02 11:00:00"),
        (1003, 1, 30.0, "2024-01-03 09:00:00"),
        (1003, 1, 30.0, "2024-01-03 09:05:00"),
    ],
    ["txn_id", "customer_id", "amount", "txn_time"],
).withColumn("txn_time", F.to_timestamp("txn_time"))

duplicates = txns.groupBy("txn_id").count().filter(F.col("count") > 1)
print("duplicate txn ids:", sorted(r.txn_id for r in duplicates.collect()))

full_duplicates = txns.join(duplicates.select("txn_id"), "txn_id", "inner")
full_duplicates.orderBy("txn_id", "txn_time").show()

w = Window.partitionBy("txn_id").orderBy(F.col("txn_time").desc())
clean = txns.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")
print("after cleanup:", clean.count())`,
      input: `txn_id, customer_id, amount, txn_time
1001, 1, 50.0, 2024-01-01 10:00:00
1001, 1, 50.0, 2024-01-01 10:00:00
1002, 2, 20.0, 2024-01-02 11:00:00
1003, 1, 30.0, 2024-01-03 09:00:00
1003, 1, 30.0, 2024-01-03 09:05:00`,
      output: `duplicate txn ids: [1001, 1003]
+------+-----------+------+-------------------+
|txn_id|customer_id|amount|           txn_time|
+------+-----------+------+-------------------+
|  1001|          1|  50.0|2024-01-01 10:00:00|
|  1001|          1|  50.0|2024-01-01 10:00:00|
|  1003|          1|  30.0|2024-01-03 09:00:00|
|  1003|          1|  30.0|2024-01-03 09:05:00|
+------+-----------+------+-------------------+

after cleanup: 3`,
      explanation: 'Counting by id finds the offenders, joining back shows every copy, and row_number keeps the newest row per id.',
      useCase: 'Payment or billing tables where a retried API call inserted the same transaction twice.',
      tip: 'If the duplicates are not exact copies, compare amounts and timestamps before deleting one. Never dedupe money blindly.'
    },
    {
      id: 'm-006',
      title: 'Month-over-month growth',
      purpose: 'Compute each month revenue and its percentage change from the previous month.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `orders = spark.createDataFrame(
    [
        ("2024-01-05", 100.0),
        ("2024-01-20", 50.0),
        ("2024-02-03", 200.0),
        ("2024-03-10", 150.0),
    ],
    ["order_date", "amount"],
).withColumn("order_date", F.to_date("order_date"))

monthly = (
    orders.withColumn("month", F.date_format("order_date", "yyyy-MM"))
    .groupBy("month")
    .agg(F.sum("amount").alias("revenue"))
    .orderBy("month")
)

growth = monthly.withColumn(
    "prev_revenue", F.lag("revenue").over(Window.orderBy("month"))
).withColumn(
    "mom_pct",
    F.round((F.col("revenue") - F.col("prev_revenue")) / F.col("prev_revenue") * 100, 2),
)
growth.show()`,
      input: `order_date, amount
2024-01-05, 100.0
2024-01-20, 50.0
2024-02-03, 200.0
2024-03-10, 150.0`,
      output: `+-------+-------+------------+-------+
|  month|revenue|prev_revenue|mom_pct|
+-------+-------+------------+-------+
|2024-01|  150.0|        NULL|   NULL|
|2024-02|  200.0|       150.0|  33.33|
|2024-03|  150.0|       200.0|  -25.0|
+-------+-------+------------+-------+`,
      explanation: 'Aggregate revenue per month, then lag it by one row in month order. The first month has no previous value, so its growth is null.',
      useCase: 'Executive dashboards and any "is it growing?" question.',
      tip: 'Guard against a zero previous revenue: dividing by zero returns null in Spark, but the meaning should be handled explicitly.'
    },
    {
      id: 'm-007',
      title: 'Running totals',
      purpose: 'Accumulate each customer amount in order and keep the running sum.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `orders = spark.createDataFrame(
    [
        (1, 1, "2024-01-01", 100.0),
        (2, 1, "2024-01-03", 50.0),
        (3, 2, "2024-01-02", 200.0),
        (4, 1, "2024-01-05", 25.0),
    ],
    ["order_id", "customer_id", "order_date", "amount"],
).withColumn("order_date", F.to_date("order_date"))

w = (
    Window.partitionBy("customer_id")
    .orderBy("order_date")
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
)
result = orders.withColumn("running_total", F.sum("amount").over(w))
result.orderBy("customer_id", "order_date").show()`,
      input: `order_id, customer_id, order_date, amount
1, 1, 2024-01-01, 100.0
2, 1, 2024-01-03, 50.0
3, 2, 2024-01-02, 200.0
4, 1, 2024-01-05, 25.0`,
      output: `+--------+-----------+----------+------+-------------+
|order_id|customer_id|order_date|amount|running_total|
+--------+-----------+----------+------+-------------+
|       1|          1|2024-01-01| 100.0|        100.0|
|       2|          1|2024-01-03|  50.0|        150.0|
|       4|          1|2024-01-05|  25.0|        175.0|
|       3|          2|2024-01-02| 200.0|        200.0|
+--------+-----------+----------+------+-------------+`,
      explanation: 'The window is per customer and ordered by date, with the frame from the first row to the current row. sum over that frame is the running total.',
      useCase: 'Account balances, cumulative sales, progress toward a target.',
      tip: 'Without rowsBetween, the default frame for an ordered window is also running, but be explicit to avoid surprises with ties.'
    },
    {
      id: 'm-008',
      title: 'Top 3 employees per department',
      purpose: 'Rank employees inside each department and keep the best three.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `employees = spark.createDataFrame(
    [
        (1, "Ana", "Engineering", 120000),
        (2, "Bob", "Engineering", 100000),
        (3, "Cara", "Engineering", 90000),
        (4, "Dan", "Engineering", 80000),
        (5, "Eve", "Sales", 95000),
        (6, "Finn", "Sales", 70000),
        (7, "Gina", "Marketing", 85000),
        (8, "Hugo", "Marketing", 82000),
    ],
    ["id", "name", "department", "salary"],
)

w = Window.partitionBy("department").orderBy(F.col("salary").desc())
top3 = (
    employees.withColumn("rnk", F.row_number().over(w))
    .filter("rnk <= 3")
    .orderBy("department", "rnk")
)
top3.show()`,
      input: `Engineering: Ana 120000, Bob 100000, Cara 90000, Dan 80000
Sales: Eve 95000, Finn 70000
Marketing: Gina 85000, Hugo 82000`,
      output: `+---+----+-----------+------+---+
| id|name| department|salary|rnk|
+---+----+-----------+------+---+
|  1| Ana|Engineering|120000|  1|
|  2| Bob|Engineering|100000|  2|
|  3|Cara|Engineering| 90000|  3|
|  7|Gina|  Marketing| 85000|  1|
|  8|Hugo|  Marketing| 82000|  2|
|  5| Eve|      Sales| 95000|  1|
|  6|Finn|      Sales| 70000|  2|
+---+----+-----------+------+---+`,
      explanation: 'row_number within each department orders by salary descending. Filtering on rank <= 3 is the top-N-per-group pattern.',
      useCase: 'Top products per category, best sellers per region, top 3 salaries per team.',
      tip: 'row_number always returns exactly N rows. rank and dense_rank keep ties, which may return more than N.'
    },
    {
      id: 'm-009',
      title: 'Compare current and previous records',
      purpose: 'Show each salary change next to the previous salary.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `changes = spark.createDataFrame(
    [
        (1, "2024-01-01", 100000),
        (1, "2024-06-01", 110000),
        (1, "2025-01-01", 105000),
        (2, "2024-01-01", 90000),
        (2, "2024-07-01", 95000),
    ],
    ["employee_id", "change_date", "salary"],
).withColumn("change_date", F.to_date("change_date"))

w = Window.partitionBy("employee_id").orderBy("change_date")
result = (
    changes.withColumn("previous_salary", F.lag("salary").over(w))
    .withColumn("delta", F.col("salary") - F.col("previous_salary"))
    .withColumn(
        "direction",
        F.when(F.col("delta").isNull(), "first record")
        .when(F.col("delta") > 0, "increase")
        .when(F.col("delta") < 0, "decrease")
        .otherwise("no change"),
    )
)
result.show()`,
      input: `employee_id, change_date, salary
1, 2024-01-01, 100000
1, 2024-06-01, 110000
1, 2025-01-01, 105000
2, 2024-01-01, 90000
2, 2024-07-01, 95000`,
      output: `+-----------+-----------+------+---------------+-----+------------+
|employee_id|change_date|salary|previous_salary|delta|   direction|
+-----------+-----------+------+---------------+-----+------------+
|          1| 2024-01-01|100000|           NULL| NULL|first record|
|          1| 2024-06-01|110000|         100000|10000|    increase|
|          1| 2025-01-01|105000|         110000|-5000|    decrease|
|          2| 2024-01-01| 90000|           NULL| NULL|first record|
|          2| 2024-07-01| 95000|          90000| 5000|    increase|
+-----------+-----------+------+---------------+-----+------------+`,
      explanation: 'lag returns the previous row salary inside each employee window. Subtracting it from the current salary gives the change and its direction.',
      useCase: 'Change tracking, SCD history review, anomaly detection on prices.',
      tip: 'lag returns the previous row even when that value is null, so clean the data or use last_value with ignorenulls first.'
    },
    {
      id: 'm-010',
      title: 'Missing dates',
      purpose: 'List calendar dates that have no sales row.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F`,
      code: `sales = spark.createDataFrame(
    [("2024-01-01", 100.0), ("2024-01-02", 150.0), ("2024-01-05", 200.0)],
    ["sale_date", "amount"],
).withColumn("sale_date", F.to_date("sale_date"))

calendar = spark.sql(
    "SELECT explode(sequence(DATE '2024-01-01', DATE '2024-01-06', INTERVAL 1 DAY)) AS cal_date"
)
missing = calendar.join(
    sales, calendar.cal_date == sales.sale_date, "left_anti"
).orderBy("cal_date")
missing.show()`,
      input: `sales:
2024-01-01, 100.0
2024-01-02, 150.0
2024-01-05, 200.0
calendar: 2024-01-01 .. 2024-01-06`,
      output: `+----------+
|  cal_date|
+----------+
|2024-01-03|
|2024-01-04|
|2024-01-06|
+----------+`,
      explanation: 'Build the full expected calendar, then left_anti join it with the actual dates. What remains has no sales row.',
      useCase: 'Detecting days a pipeline failed to load, or gaps in a time series.',
      tip: 'Generate the calendar from min and max of your data instead of hard-coding dates, and decide whether weekends are legitimately empty.'
    },
    {
      id: 'm-011',
      title: 'Consecutive login days',
      purpose: 'Find runs of consecutive days per user, the gaps-and-islands pattern.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `logins = spark.createDataFrame(
    [
        (1, "2024-01-01"), (1, "2024-01-02"), (1, "2024-01-03"), (1, "2024-01-05"),
        (2, "2024-01-01"), (2, "2024-01-02"),
    ],
    ["user_id", "login_date"],
).withColumn("login_date", F.to_date("login_date"))

w = Window.partitionBy("user_id").orderBy("login_date")
grouped = logins.withColumn(
    "grp", F.date_sub("login_date", F.row_number().over(w).cast("int"))
)

streaks = (
    grouped.groupBy("user_id", "grp")
    .agg(
        F.count("*").alias("days"),
        F.min("login_date").alias("start_date"),
        F.max("login_date").alias("end_date"),
    )
    .filter("days >= 2")
    .drop("grp")
    .orderBy("user_id", "start_date")
)
streaks.show()

longest = streaks.groupBy("user_id").agg(F.max("days").alias("longest_streak"))
longest.orderBy("user_id").show()`,
      input: `user_id, login_date
1, 2024-01-01
1, 2024-01-02
1, 2024-01-03
1, 2024-01-05
2, 2024-01-01
2, 2024-01-02`,
      output: `+-------+----+----------+----------+
|user_id|days|start_date|  end_date|
+-------+----+----------+----------+
|      1|   3|2024-01-01|2024-01-03|
|      2|   2|2024-01-01|2024-01-02|
+-------+----+----------+----------+

+-------+--------------+
|user_id|longest_streak|
+-------+--------------+
|      1|             3|
|      2|             2|
+-------+--------------+`,
      explanation: 'For consecutive dates, date minus row_number is constant. Grouping by that value isolates each streak, and count gives its length.',
      useCase: 'Login streaks, uptime runs, consecutive failed payments.',
      tip: 'Deduplicate dates per user first. Two logins on the same day break the row_number arithmetic.'
    },
    {
      id: 'm-012',
      title: 'Cumulative revenue',
      purpose: 'Accumulate daily revenue over the whole timeline.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.window import Window`,
      code: `daily = spark.createDataFrame(
    [
        ("2024-01-01", 100.0),
        ("2024-01-02", 50.0),
        ("2024-01-03", 200.0),
        ("2024-01-04", 25.0),
    ],
    ["order_date", "revenue"],
).withColumn("order_date", F.to_date("order_date"))

w = (
    Window.orderBy("order_date")
    .rowsBetween(Window.unboundedPreceding, Window.currentRow)
)
result = daily.withColumn("cumulative_revenue", F.sum("revenue").over(w))
result.orderBy("order_date").show()`,
      input: `order_date, revenue
2024-01-01, 100.0
2024-01-02, 50.0
2024-01-03, 200.0
2024-01-04, 25.0`,
      output: `+----------+-------+------------------+
|order_date|revenue|cumulative_revenue|
+----------+-------+------------------+
|2024-01-01|  100.0|             100.0|
|2024-01-02|   50.0|             150.0|
|2024-01-03|  200.0|             350.0|
|2024-01-04|   25.0|             375.0|
+----------+-------+------------------+`,
      explanation: 'An ordered window with the frame from the first row to the current row turns sum into a cumulative sum.',
      useCase: 'Revenue year-to-date, cumulative signups, account balance over time.',
      tip: 'An ordered window is processed by one task per partition. For huge data, partition the window or aggregate before applying it.'
    },
    {
      id: 'm-013',
      title: 'Records present in one DataFrame but not another',
      purpose: 'Compute both set difference and key-based anti join.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F`,
      code: `df_a = spark.createDataFrame(
    [(1, "Ana"), (2, "Bob"), (3, "Cara")], ["id", "name"]
)
df_b = spark.createDataFrame(
    [(2, "Bob"), (3, "Cara"), (4, "Dan")], ["id", "name"]
)

print("in A only (exceptAll):")
df_a.exceptAll(df_b).orderBy("id").show()

print("in A only (left_anti):")
df_a.join(df_b, "id", "left_anti").orderBy("id").show()

print("in B only:")
df_b.join(df_a, "id", "left_anti").orderBy("id").show()`,
      input: `A:
1, Ana
2, Bob
3, Cara
B:
2, Bob
3, Cara
4, Dan`,
      output: `in A only (exceptAll):
+---+----+
| id|name|
+---+----+
|  1| Ana|
+---+----+

in A only (left_anti):
+---+----+
| id|name|
+---+----+
|  1|Ana |
+---+----+

in B only:
+---+----+
| id|name|
+---+----+
|  4| Dan|
+---+----+`,
      explanation: 'exceptAll compares whole rows and keeps duplicates; left_anti compares only the join key. Both find rows of A with no counterpart in B.',
      useCase: 'Reconciling two systems: source rows that never reached the target.',
      tip: 'exceptAll matches on every column, so a single changed attribute makes a row look "only in A". Join on the business key when you mean identity.'
    }
  ]
};
