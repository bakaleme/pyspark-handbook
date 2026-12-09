export default {
  category: 'E',
  name: 'Joins',
  examples: [
    {
      id: 'e-001',
      title: 'Inner join: match orders with customers',
      purpose: 'Combine orders with the customer who placed them, keeping only rows that match on both sides.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = orders.join(customers, on='customer_id', how='inner')
result.orderBy('order_id').show()`,
      input: `orders (order_id, customer_id, amount, status, order_date)
1, 101, 250.0, completed, 2024-01-15
2, 102, 120.0, completed, 2024-01-16
3, 103,  90.0, pending,   2024-01-17

customers (customer_id, name, city, signup_date)
101, Alice, Paris, 2023-11-02
102, Bob,   Lyon,  2024-01-05
104, Dana,  Nice,  2024-01-20`,
      output: `+-----------+--------+------+---------+----------+-----+-----+-----------+
|customer_id|order_id|amount|   status|order_date| name| city|signup_date|
+-----------+--------+------+---------+----------+-----+-----+-----------+
|        101|       1| 250.0|completed|2024-01-15|Alice|Paris| 2023-11-02|
|        102|       2| 120.0|completed|2024-01-16|  Bob| Lyon| 2024-01-05|
+-----------+--------+------+---------+----------+-----+-----+-----------+`,
      explanation: 'An inner join keeps only keys present in both DataFrames. Order 3 has customer 103, who is not in customers, so it disappears.',
      useCase: 'Enriching an orders table with customer details before loading a warehouse fact table.',
      tip: 'Use on="customer_id" (a string) instead of a join expression: Spark then keeps one key column instead of two duplicate ones.',
    },
    {
      id: 'e-002',
      title: 'Left join: keep every order',
      purpose: 'Attach customer details but never drop an order, even when the customer is unknown.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = orders.join(customers, on='customer_id', how='left')
result.orderBy('order_id').show()`,
      input: `orders: 3 rows, customers: 3 rows (same data as the inner join example).
Order 3 references customer_id 103, which has no customer row.`,
      output: `+-----------+--------+------+---------+----------+-----+-----+-----------+
|customer_id|order_id|amount|   status|order_date| name| city|signup_date|
+-----------+--------+------+---------+----------+-----+-----+-----------+
|        101|       1| 250.0|completed|2024-01-15|Alice|Paris| 2023-11-02|
|        102|       2| 120.0|completed|2024-01-16|  Bob| Lyon| 2024-01-05|
|        103|       3|  90.0|  pending|2024-01-17| NULL| NULL|       NULL|
+-----------+--------+------+---------+----------+-----+-----+-----------+`,
      explanation: 'A left join keeps every row of the left DataFrame. Order 3 survives, and its customer columns are filled with null.',
      useCase: 'Keeping all raw orders in a pipeline even when the customer dimension has not loaded yet.',
      tip: 'A filter on a right-side column after the join turns it back into an inner join. Filter before the join, or allow nulls, if you want to keep unmatched rows.',
    },
    {
      id: 'e-003',
      title: 'Right join: keep every customer',
      purpose: 'Keep all customers and attach their orders, including customers who never ordered.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = orders.join(customers, on='customer_id', how='right')
result.orderBy('customer_id').show()`,
      input: `orders: 3 rows, customers: 3 rows.
Customer 104 has no orders. Order 3 (customer 103) has no customer.`,
      output: `+-----------+--------+------+---------+----------+-----+-----+-----------+
|customer_id|order_id|amount|   status|order_date| name| city|signup_date|
+-----------+--------+------+---------+----------+-----+-----+-----------+
|        101|       1| 250.0|completed|2024-01-15|Alice|Paris| 2023-11-02|
|        102|       2| 120.0|completed|2024-01-16|  Bob| Lyon| 2024-01-05|
|        104|    NULL|  NULL|     NULL|      NULL| Dana| Nice| 2024-01-20|
+-----------+--------+------+---------+----------+-----+-----+-----------+`,
      explanation: 'A right join keeps every row of the right DataFrame. Customer 104 appears with null order columns, and the orphan order 3 is dropped.',
      useCase: 'Auditing a dimension table: list every customer, ordered or not.',
      tip: 'Prefer left joins and swap the DataFrames: left joins read more naturally and are easier to reason about.',
    },
    {
      id: 'e-004',
      title: 'Full outer join: reconcile both sides',
      purpose: 'Keep unmatched rows from both DataFrames so nothing is silently lost.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = orders.join(customers, on='customer_id', how='full')
result.orderBy('customer_id').show()`,
      input: `orders: 3 rows, customers: 3 rows.
Keys: 101 and 102 exist on both sides, 103 only in orders, 104 only in customers.`,
      output: `+-----------+--------+------+---------+----------+-----+-----+-----------+
|customer_id|order_id|amount|   status|order_date| name| city|signup_date|
+-----------+--------+------+---------+----------+-----+-----+-----------+
|        101|       1| 250.0|completed|2024-01-15|Alice|Paris| 2023-11-02|
|        102|       2| 120.0|completed|2024-01-16|  Bob| Lyon| 2024-01-05|
|        103|       3|  90.0|  pending|2024-01-17| NULL| NULL|       NULL|
|        104|    NULL|  NULL|     NULL|      NULL| Dana| Nice| 2024-01-20|
+-----------+--------+------+---------+----------+-----+-----+-----------+`,
      explanation: 'A full outer join keeps all keys. Matched keys get both sides, and unmatched keys get nulls on the missing side.',
      useCase: 'Reconciling two systems, for example orders in Kafka against customers in a CRM, to find records missing on either side.',
      tip: 'With on="customer_id" Spark coalesces the key for you. If you join on an expression, coalesce the two key columns yourself or unmatched rows will have a null key.',
    },
    {
      id: 'e-005',
      title: 'Left semi join: keep matching left rows only',
      purpose: 'Filter the left DataFrame to rows that have at least one match, without duplicating them.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = customers.join(orders, on='customer_id', how='left_semi')
result.orderBy('customer_id').show()`,
      input: `customers: 101 Alice, 102 Bob, 104 Dana
orders: customer_id 101, 102, 103`,
      output: `+-----------+-----+-----+-----------+
|customer_id| name| city|signup_date|
+-----------+-----+-----+-----------+
|        101|Alice|Paris| 2023-11-02|
|        102|  Bob| Lyon| 2024-01-05|
+-----------+-----+-----+-----------+`,
      explanation: 'A left semi join returns only the left columns and only rows that have a match on the right. Each row appears once, no matter how many orders it has.',
      useCase: 'Keeping only active customers, or only records that pass an existence check, before an expensive aggregation.',
      tip: 'semi and anti joins are the efficient way to write EXISTS and NOT EXISTS. Do not emulate them with a left join plus dropDuplicates.',
    },
    {
      id: 'e-006',
      title: 'Left anti join: find rows with no match',
      purpose: 'Return left rows that have no match at all on the right.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 103, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = customers.join(orders, on='customer_id', how='left_anti')
result.orderBy('customer_id').show()`,
      input: `customers: 101 Alice, 102 Bob, 104 Dana
orders: customer_id 101, 102, 103`,
      output: `+-----------+----+----+-----------+
|customer_id|name|city|signup_date|
+-----------+----+----+-----------+
|        104|Dana|Nice| 2024-01-20|
+-----------+----+----+-----------+`,
      explanation: 'A left anti join returns only left rows without a match. Dana (104) has no order, so she is the only row kept.',
      useCase: 'Finding customers who never ordered, users who never logged in, or files with no matching record.',
      tip: 'Anti joins keep duplicate left rows. Call distinct() on the left side first if you need unique keys.',
    },
    {
      id: 'e-007',
      title: 'Cross join: build every combination',
      purpose: 'Pair every row of one DataFrame with every row of another.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `sizes = spark.createDataFrame([('S',), ('M',), ('L',)], ['size'])
colors = spark.createDataFrame([('red',), ('blue',)], ['color'])

combinations = sizes.crossJoin(colors)
print('Number of combinations:', combinations.count())
combinations.show()`,
      input: `sizes: S, M, L (3 rows)
colors: red, blue (2 rows)`,
      output: `Number of combinations: 6
+----+-----+
|size|color|
+----+-----+
|   S|  red|
|   S| blue|
|   M|  red|
|   L|  red|
|   M| blue|
|   L| blue|
+----+-----+`,
      explanation: 'A cross join has no join condition: the result is the cartesian product, 3 x 2 = 6 rows.',
      useCase: 'Generating a complete date x store grid so a report has a row for every combination, even zero-sales days.',
      tip: 'A cross join grows as rows(left) x rows(right). Never cross join two large tables; filter or aggregate first.',
    },
    {
      id: 'e-008',
      title: 'Self join: compare rows of the same DataFrame',
      purpose: 'Join a DataFrame to itself to find pairs of related rows.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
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

e1 = employees.alias('e1')
e2 = employees.alias('e2')

pairs = (
    e1.join(
        e2,
        on=(F.col('e1.city') == F.col('e2.city')) & (F.col('e1.id') < F.col('e2.id')),
    )
    .select(
        F.col('e1.name').alias('employee_1'),
        F.col('e2.name').alias('employee_2'),
        F.col('e1.city').alias('city'),
    )
    .orderBy('city', 'employee_1', 'employee_2')
)
pairs.show()`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Engineering, 100000, Paris
3, Cara,  Marketing,    90000, Lyon
4, Dan,   Marketing,    95000, Lyon
5, Eve,   Sales,        85000, Paris`,
      output: `+----------+----------+-----+
|employee_1|employee_2| city|
+----------+----------+-----+
|      Cara|       Dan| Lyon|
|     Alice|       Bob|Paris|
|     Alice|       Eve|Paris|
|       Bob|       Eve|Paris|
+----------+----------+-----+`,
      explanation: 'The DataFrame is joined to itself under two aliases. The condition id < id keeps each pair once and removes pairs of a row with itself.',
      useCase: 'Finding duplicate records, colleague pairs, or an employee-to-manager hierarchy (join on manager_id = id).',
      tip: 'Always alias both sides. Without aliases the columns are ambiguous and Spark raises an AnalysisException.',
    },
    {
      id: 'e-009',
      title: 'Join on multiple columns',
      purpose: 'Match rows only when two key columns agree.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Engineering', 100000, 'Paris'),
        (3, 'Cara', 'Marketing', 90000, 'Lyon'),
        (4, 'Dan', 'Marketing', 95000, 'Lyon'),
        (5, 'Eve', 'Marketing', 85000, 'Paris'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

dept_offices = spark.createDataFrame(
    [
        ('Engineering', 'Paris', 'HQ'),
        ('Marketing', 'Lyon', 'Annex'),
        ('Sales', 'Paris', 'HQ'),
    ],
    ['department', 'city', 'office'],
)

result = employees.join(dept_offices, on=['department', 'city'], how='inner')
result.orderBy('id').show()`,
      input: `employees: 5 rows (Engineering/Paris x2, Marketing/Lyon x2, Marketing/Paris)
dept_offices: Engineering/Paris, Marketing/Lyon, Sales/Paris`,
      output: `+-----------+-----+---+-----+------+------+
| department| city| id| name|salary|office|
+-----------+-----+---+-----+------+------+
|Engineering|Paris|  1|Alice|120000|    HQ|
|Engineering|Paris|  2|  Bob|100000|    HQ|
|  Marketing| Lyon|  3| Cara| 90000| Annex|
|  Marketing| Lyon|  4|  Dan| 95000| Annex|
+-----------+-----+---+-----+------+------+`,
      explanation: 'The join key is the list ["department", "city"], so both columns must match. Eve is in Marketing/Paris, a combination that has no office, so she is dropped.',
      useCase: 'Matching facts to dimensions that need a composite key, such as product_id + region or store_id + date.',
      tip: 'Pass a list to on= so Spark keeps a single pair of key columns. With an expression you get both copies and must drop one.',
    },
    {
      id: 'e-010',
      title: 'Broadcast join for a small table',
      purpose: 'Ship a small DataFrame to every executor to avoid a shuffle of the big table.',
      difficulty: 'Advanced',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 101, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

result = orders.join(F.broadcast(customers), on='customer_id', how='inner')
result.orderBy('order_id').show()`,
      input: `orders: 3 rows (customer_id 101, 102, 101)
customers: 3 rows (customer_id 101, 102, 104)`,
      output: `+-----------+--------+------+---------+----------+-----+-----+-----------+
|customer_id|order_id|amount|   status|order_date| name| city|signup_date|
+-----------+--------+------+---------+----------+-----+-----+-----------+
|        101|       1| 250.0|completed|2024-01-15|Alice|Paris| 2023-11-02|
|        102|       2| 120.0|completed|2024-01-16|  Bob| Lyon| 2024-01-05|
|        101|       3|  90.0|  pending|2024-01-17|Alice|Paris| 2023-11-02|
+-----------+--------+------+---------+----------+-----+-----+-----------+`,
      explanation: 'F.broadcast marks customers as small enough to be copied to every executor. Spark then does a broadcast hash join: no shuffle of the orders table.',
      useCase: 'Joining a huge fact table to a small lookup or dimension table, such as country codes or product categories.',
      tip: 'Only broadcast tables that comfortably fit in executor memory (a few hundred MB at most). Spark already auto-broadcasts under spark.sql.autoBroadcastJoinThreshold (10 MB by default).',
    },
    {
      id: 'e-011',
      title: 'Finding unmatched records on both sides',
      purpose: 'Report keys that exist in one DataFrame but not the other, in both directions.',
      difficulty: 'Interview',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 999, 90.0, 'pending', '2024-01-17'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
        (104, 'Dana', 'Nice', '2024-01-20'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

unknown_customers = orders.select('customer_id').distinct().join(
    customers, on='customer_id', how='left_anti'
)
customers_without_orders = customers.join(orders, on='customer_id', how='left_anti')

print('Customer ids in orders but missing from customers:')
unknown_customers.orderBy('customer_id').show()

print('Customers with no orders:')
customers_without_orders.orderBy('customer_id').show()`,
      input: `orders: customer_id 101, 102, 999
customers: customer_id 101, 102, 104`,
      output: `Customer ids in orders but missing from customers:
+-----------+
|customer_id|
+-----------+
|        999|
+-----------+

Customers with no orders:
+-----------+----+----+-----------+
|customer_id|name|city|signup_date|
+-----------+----+----+-----------+
|        104|Dana|Nice| 2024-01-20|
+-----------+----+----+-----------+`,
      explanation: 'Each direction is one anti join. In the first, orders is the left side and customers the right; in the second, the roles swap. distinct() avoids repeating a key that appears in many orders.',
      useCase: 'Data-quality checks: orphan foreign keys and unused dimension records before a load.',
      tip: 'distinct() before the anti join keeps the output at key level and makes the check cheaper on large fact tables.',
    },
    {
      id: 'e-012',
      title: 'Handle duplicate columns after a join',
      purpose: 'Disambiguate columns with the same name coming from both sides of a join.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Sales', 90000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

c = customers.alias('c')
e = employees.alias('e')

joined = c.join(e, on=F.col('c.city') == F.col('e.city'), how='inner')
print('After the join: name and city are duplicated')
joined.show()

print('Selecting with aliases:')
joined.select(
    F.col('c.customer_id').alias('customer_id'),
    F.col('c.name').alias('customer_name'),
    F.col('e.name').alias('employee_name'),
    F.col('c.city').alias('city'),
).orderBy('customer_id').show()`,
      input: `customers: 101 Alice Paris, 102 Bob Lyon
employees: 1 Alice Engineering Paris, 2 Bob Sales Lyon`,
      output: `After the join: name and city are duplicated
+-----------+-----+-----+-----------+---+-----+-----------+------+-----+
|customer_id| name| city|signup_date| id| name| department|salary| city|
+-----------+-----+-----+-----------+---+-----+-----------+------+-----+
|        101|Alice|Paris| 2023-11-02|  1|Alice|Engineering|120000|Paris|
|        102|  Bob| Lyon| 2024-01-05|  2|  Bob|      Sales| 90000| Lyon|
+-----------+-----+-----+-----------+---+-----+-----------+------+-----+

Selecting with aliases:
+-----------+-------------+-------------+-----+
|customer_id|customer_name|employee_name| city|
+-----------+-------------+-------------+-----+
|        101|        Alice|        Alice|Paris|
|        102|          Bob|          Bob| Lyon|
+-----------+-------------+-------------+-----+`,
      explanation: 'Both DataFrames have name and city, so the joined frame has two columns with each name. Aliasing the DataFrames lets you select each side with c.name and e.name, and rename them in the output.',
      useCase: 'Joining two tables that share generic column names such as id, name, created_at, or status.',
      tip: 'When joining on an expression, also drop the redundant key: joined.drop(e.city). Joining with on="city" avoids the duplicate from the start.',
    },
    {
      id: 'e-013',
      title: 'Chain three joins',
      purpose: 'Build a wider result by joining several DataFrames one after another.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 102, 120.0, 'completed', '2024-01-16'),
        (3, 101, 90.0, 'pending', '2024-02-01'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [
        (101, 'Alice', 'Paris', '2023-11-02'),
        (102, 'Bob', 'Lyon', '2024-01-05'),
    ],
    ['customer_id', 'name', 'city', 'signup_date'],
)

regions = spark.createDataFrame(
    [('Paris', 'Europe'), ('Lyon', 'Europe'), ('New York', 'Americas')],
    ['city', 'region'],
)

result = (
    orders.join(customers, on='customer_id', how='inner')
    .join(regions, on='city', how='inner')
    .select('order_id', 'customer_id', 'name', 'city', 'region', 'amount')
    .orderBy('order_id')
)
result.show()`,
      input: `orders: 3 rows
customers: 101 Alice Paris, 102 Bob Lyon
regions: Paris Europe, Lyon Europe, New York Americas`,
      output: `+--------+-----------+-----+-----+------+------+
|order_id|customer_id| name| city|region|amount|
+--------+-----------+-----+-----+------+------+
|       1|        101|Alice|Paris|Europe| 250.0|
|       2|        102|  Bob| Lyon|Europe| 120.0|
|       3|        101|Alice|Paris|Europe|  90.0|
+--------+-----------+-----+-----+------+------+`,
      explanation: 'Each join returns a new DataFrame that the next join uses. Chaining is reads top to bottom, like a pipeline.',
      useCase: 'Building a reporting table from facts, dimensions and lookup tables.',
      tip: 'Chain joins instead of nesting them: it stays readable and Spark optimizes the whole chain together.',
    },
    {
      id: 'e-014',
      title: 'Aggregate before joining to avoid fan-out',
      purpose: 'Pre-aggregate the many side so the join keeps one row per customer.',
      difficulty: 'Interview',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 101, 120.0, 'completed', '2024-01-16'),
        (3, 101, 80.0, 'pending', '2024-01-17'),
        (4, 102, 200.0, 'completed', '2024-01-18'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

customers = spark.createDataFrame(
    [(101, 'Alice', 'Paris'), (102, 'Bob', 'Lyon'), (103, 'Cara', 'Nice')],
    ['customer_id', 'name', 'city'],
)

order_stats = orders.groupBy('customer_id').agg(
    F.count('order_id').alias('order_count'),
    F.sum('amount').alias('total_amount'),
)

result = (
    customers.join(order_stats, on='customer_id', how='left')
    .fillna({'order_count': 0, 'total_amount': 0.0})
    .orderBy('customer_id')
)
result.show()

raw_rows = customers.join(orders, on='customer_id', how='left').count()
print('Rows joining raw orders first:', raw_rows)
print('Rows joining aggregated stats:', result.count())`,
      input: `orders: 4 rows (customer 101 has 3 orders, 102 has 1)
customers: 101 Alice, 102 Bob, 103 Cara`,
      output: `+-----------+-----+-----+-----------+------------+
|customer_id| name| city|order_count|total_amount|
+-----------+-----+-----+-----------+------------+
|        101|Alice|Paris|          3|       450.0|
|        102|  Bob| Lyon|          1|       200.0|
|        103| Cara| Nice|          0|         0.0|
+-----------+-----+-----+-----------+------------+

Rows joining raw orders first: 5
Rows joining aggregated stats: 3`,
      explanation: 'Joining the raw orders first repeats each customer once per order (5 rows). Aggregating orders per customer first keeps one row per customer, and the left join plus fillna gives zeros to Cara.',
      useCase: 'Customer 360 tables and any fact-to-dimension enrichment where the dimension must stay at one row per key.',
      tip: 'Fan-out silently inflates sums and counts. Check counts before and after every join of a one-to-many relationship.',
    },
  ],
};
