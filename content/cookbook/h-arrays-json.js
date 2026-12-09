export default {
  category: 'H',
  name: 'Arrays, Maps and JSON',
  examples: [
    {
      id: 'h-001',
      title: 'explode: one row per array element',
      purpose: 'Turn an array column into multiple rows, one per element.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, ['apple', 'banana']),
        (2, ['cherry']),
    ],
    ['order_id', 'items'],
)

result = orders.select('order_id', F.explode('items').alias('item'))
result.show()`,
      input: `orders
1, [apple, banana]
2, [cherry]`,
      output: `+--------+------+
|order_id|  item|
+--------+------+
|       1| apple|
|       1|banana|
|       2|cherry|
+--------+------+`,
      explanation: 'explode is a generator: it emits one output row per array element and repeats the other selected columns. The array is replaced by the scalar element.',
      useCase: 'Normalizing a list column (order line items, tags) into rows for aggregation.',
      tip: 'explode drops rows whose array is empty or null. Use explode_outer to keep them, and never select another generator in the same select.',
    },
    {
      id: 'h-002',
      title: 'explode_outer: keep empty arrays',
      purpose: 'Explode an array but keep rows where it is null or empty.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, ['apple', 'banana']),
        (2, None),
        (3, []),
    ],
    ['order_id', 'items'],
)

result = orders.select('order_id', F.explode_outer('items').alias('item'))
result.show()`,
      input: `orders
1, [apple, banana]
2, null
3, []`,
      output: `+--------+------+
|order_id|  item|
+--------+------+
|       1| apple|
|       1|banana|
|       2|  NULL|
|       3|  NULL|
+--------+------+`,
      explanation: 'explode_outer behaves like explode but emits one row with a null element for null or empty arrays. No order is lost.',
      useCase: 'Keeping every parent row when flattening optional lists, so totals per parent stay complete.',
      tip: 'If you count after exploding, filter nulls first: explode_outer duplicates the parent row with a null child.',
    },
    {
      id: 'h-003',
      title: 'collect_list: gather values into an array',
      purpose: 'Aggregate all values of a group into one array, keeping duplicates.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 101, 120.0, 'completed', '2024-01-16'),
        (3, 102, 90.0, 'pending', '2024-01-17'),
        (4, 101, 80.0, 'pending', '2024-01-18'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

result = orders.groupBy('customer_id').agg(
    F.collect_list('status').alias('statuses'),
    F.collect_list('amount').alias('amounts'),
).orderBy('customer_id')
result.show(truncate=False)`,
      input: `orders
1, 101, 250.0, completed
2, 101, 120.0, completed
3, 102,  90.0, pending
4, 101,  80.0, pending`,
      output: `+-----------+-------------------------------+--------------------+
|customer_id|statuses                       |amounts             |
+-----------+-------------------------------+--------------------+
|101        |[completed, completed, pending]|[250.0, 120.0, 80.0]|
|102        |[pending]                      |[90.0]              |
+-----------+-------------------------------+--------------------+`,
      explanation: 'collect_list aggregates every value of the group into an array, preserving duplicates: customer 101 has two completed statuses.',
      useCase: 'Building a history array per entity, or preparing grouped input for a later explode.',
      tip: 'The order inside the array is not guaranteed. Sort the rows first or use sort_array on the result when order matters.',
    },
    {
      id: 'h-004',
      title: 'collect_set: gather distinct values',
      purpose: 'Aggregate unique values of a group into one array.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `orders = spark.createDataFrame(
    [
        (1, 101, 250.0, 'completed', '2024-01-15'),
        (2, 101, 120.0, 'completed', '2024-01-16'),
        (3, 102, 90.0, 'pending', '2024-01-17'),
        (4, 101, 80.0, 'pending', '2024-01-18'),
    ],
    ['order_id', 'customer_id', 'amount', 'status', 'order_date'],
)

result = orders.groupBy('customer_id').agg(
    F.collect_set('status').alias('distinct_statuses'),
).orderBy('customer_id')
result.show()`,
      input: `orders
1, 101, completed
2, 101, completed
3, 102, pending
4, 101, pending`,
      output: `+-----------+--------------------+
|customer_id|   distinct_statuses|
+-----------+--------------------+
|        101|[completed, pending]|
|        102|           [pending]|
+-----------+--------------------+`,
      explanation: 'collect_set removes duplicates, so customer 101 gets two values instead of three. The order of elements is not defined.',
      useCase: 'Counting distinct categories per user, or listing the unique channels that touched a customer.',
      tip: 'Use size(collect_set(col)) to count distinct values, but prefer countDistinct for that: it uses less memory than building arrays.',
    },
    {
      id: 'h-005',
      title: 'array: build an array column',
      purpose: 'Create an array from several columns or literals and inspect it.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Sales', 90000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

result = employees.select(
    'name',
    F.array('name', 'city').alias('name_city'),
    F.array(F.lit(1), F.lit(2), F.lit(3)).alias('numbers'),
)
result = (
    result.withColumn('array_size', F.size('name_city'))
    .withColumn('first_element', F.element_at('name_city', 1))
)
result.show(truncate=False)`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Sales,        90000, Lyon`,
      output: `+-----+--------------+---------+----------+-------------+
|name |name_city     |numbers  |array_size|first_element|
+-----+--------------+---------+----------+-------------+
|Alice|[Alice, Paris]|[1, 2, 3]|2         |Alice        |
|Bob  |[Bob, Lyon]   |[1, 2, 3]|2         |Bob          |
+-----+--------------+---------+----------+-------------+`,
      explanation: 'array combines columns and literals into one ArrayType column. size returns its length and element_at is 1-based: index 1 is the first element.',
      useCase: 'Packing related fields into one array for later explode, or building feature vectors.',
      tip: 'All elements of an array share one type. Mixing numbers and strings casts the numbers to strings.',
    },
    {
      id: 'h-006',
      title: 'struct: group columns into a record',
      purpose: 'Nest several columns into a single struct and access its fields.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Sales', 90000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

result = employees.select('id', F.struct('name', 'department', 'salary').alias('info'))
result = (
    result.withColumn('employee_name', F.col('info.name'))
    .withColumn(
        'salary_band',
        F.when(F.col('info.salary') >= 100000, 'high').otherwise('standard'),
    )
)
result.show(truncate=False)`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Sales,        90000, Lyon`,
      output: `+---+----------------------------+-------------+-----------+
|id |info                        |employee_name|salary_band|
+---+----------------------------+-------------+-----------+
|1  |{Alice, Engineering, 120000}|Alice        |high       |
|2  |{Bob, Sales, 90000}         |Bob          |standard   |
+---+----------------------------+-------------+-----------+`,
      explanation: 'struct turns columns into a nested object with named fields. Access a field with a dot: info.name. The struct stays one column.',
      useCase: 'Shaping output for JSON APIs and semi-structured storage without exploding the schema.',
      tip: 'Struct fields keep nullability and order. Unlike arrays, you can access fields by name, which survives reordering.',
    },
    {
      id: 'h-007',
      title: 'map: key-value column',
      purpose: 'Build a MapType column and read a value by key.',
      difficulty: 'Intermediate',
      imports: 'from pyspark.sql import functions as F',
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Sales', 90000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

result = employees.select(
    'id',
    F.create_map(
        F.lit('name'), F.col('name'),
        F.lit('city'), F.col('city'),
    ).alias('info'),
)
result = result.withColumn('employee_name', F.col('info')['name'])
result.show(truncate=False)`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Sales,        90000, Lyon`,
      output: `+---+------------------------------+-------------+
|id |info                          |employee_name|
+---+------------------------------+-------------+
|1  |{name -> Alice, city -> Paris}|Alice        |
|2  |{name -> Bob, city -> Lyon}   |Bob          |
+---+------------------------------+-------------+`,
      explanation: 'create_map builds a map from alternating key and value expressions. Bracket access info["name"] returns the value, or null if the key is missing.',
      useCase: 'Dynamic attributes such as per-country tax rates or arbitrary tags keyed by name.',
      tip: 'Map keys must all have the same type, and maps are unordered. If you need a fixed schema, prefer struct.',
    },
    {
      id: 'h-008',
      title: 'array_contains: test for an element',
      purpose: 'Check whether an array column contains a value, then filter on it.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `posts = spark.createDataFrame(
    [
        (1, ['spark', 'python']),
        (2, ['sql']),
        (3, ['spark', 'etl']),
    ],
    ['post_id', 'tags'],
)

tagged = posts.withColumn('has_spark', F.array_contains('tags', 'spark'))
tagged.show()

print('Posts tagged spark:')
tagged.filter('has_spark').show()`,
      input: `posts
1, [spark, python]
2, [sql]
3, [spark, etl]`,
      output: `+-------+---------------+---------+
|post_id|           tags|has_spark|
+-------+---------------+---------+
|      1|[spark, python]|     true|
|      2|          [sql]|    false|
|      3|   [spark, etl]|     true|
+-------+---------------+---------+

Posts tagged spark:
+-------+---------------+---------+
|post_id|           tags|has_spark|
+-------+---------------+---------+
|      1|[spark, python]|     true|
|      3|   [spark, etl]|     true|
+-------+---------------+---------+`,
      explanation: 'array_contains returns true when the value is in the array, and null when the array itself is null. The boolean column can then drive a filter.',
      useCase: 'Segmenting users by interest tags, or routing records that mention a keyword.',
      tip: 'For multiple values use array_overlap or a semi join against a list. array_contains only checks one value.',
    },
    {
      id: 'h-009',
      title: 'from_json: parse a JSON string with a schema',
      purpose: 'Convert a JSON string column into typed struct fields.',
      difficulty: 'Intermediate',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import (
    ArrayType,
    IntegerType,
    StringType,
    StructField,
    StructType,
)`,
      code: `schema = StructType([
    StructField('user_id', IntegerType()),
    StructField('event_type', StringType()),
    StructField('items', ArrayType(StringType())),
])

df = spark.createDataFrame(
    [
        ('{"user_id": 1, "event_type": "click", "items": ["home", "cart"]}',),
        ('{"user_id": 2, "event_type": "view", "items": []}',),
    ],
    ['payload'],
)

parsed = df.select(F.from_json('payload', schema).alias('data'))
parsed.select('data.user_id', 'data.event_type', 'data.items').show()`,
      input: `payload
{"user_id": 1, "event_type": "click", "items": ["home", "cart"]}
{"user_id": 2, "event_type": "view", "items": []}`,
      output: `+-------+----------+------------+
|user_id|event_type|       items|
+-------+----------+------------+
|      1|     click|[home, cart]|
|      2|      view|          []|
+-------+----------+------------+`,
      explanation: 'from_json parses each string with the given schema and returns a struct. You then read fields with dots. Unknown keys are ignored and missing keys become null.',
      useCase: 'Parsing Kafka messages or API payloads stored as JSON strings.',
      tip: 'Always pass an explicit schema. Without it (or with a schema that does not match) fields silently become null instead of failing.',
    },
    {
      id: 'h-010',
      title: 'to_json: serialize a struct to JSON',
      purpose: 'Turn struct or array columns into a JSON string.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `employees = spark.createDataFrame(
    [
        (1, 'Alice', 'Engineering', 120000, 'Paris'),
        (2, 'Bob', 'Sales', 90000, 'Lyon'),
    ],
    ['id', 'name', 'department', 'salary', 'city'],
)

df = employees.select('id', F.struct('name', 'department', 'salary').alias('info'))
result = df.withColumn('info_json', F.to_json('info'))
result.show(truncate=False)`,
      input: `employees
1, Alice, Engineering, 120000, Paris
2, Bob,   Sales,        90000, Lyon`,
      output: `+---+----------------------------+-----------------------------------------------------------+
|id |info                        |info_json                                                  |
+---+----------------------------+-----------------------------------------------------------+
|1  |{Alice, Engineering, 120000}|{"name":"Alice","department":"Engineering","salary":120000}|
|2  |{Bob, Sales, 90000}         |{"name":"Bob","department":"Sales","salary":90000}         |
+---+----------------------------+-----------------------------------------------------------+`,
      explanation: 'to_json serializes a struct, array or map column into a compact JSON string, one object per row.',
      useCase: 'Writing nested data to Kafka, or storing a flexible attribute object in a string column.',
      tip: 'to_json keeps only the struct fields you built. It is the natural inverse of from_json and useful for round-trip tests.',
    },
    {
      id: 'h-011',
      title: 'get_json_object: extract without a schema',
      purpose: 'Pull one field out of a JSON string using a JSON path.',
      difficulty: 'Beginner',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame(
    [
        ('{"user_id": 1, "event_type": "click", "city": "Paris"}',),
        ('{"user_id": 2, "event_type": "view", "city": "Lyon"}',),
    ],
    ['payload'],
)

result = df.select(
    F.get_json_object('payload', '$.user_id').alias('user_id'),
    F.get_json_object('payload', '$.event_type').alias('event_type'),
    F.get_json_object('payload', '$.missing').alias('missing'),
)
result.show()`,
      input: `payload
{"user_id": 1, "event_type": "click", "city": "Paris"}
{"user_id": 2, "event_type": "view", "city": "Lyon"}`,
      output: `+-------+----------+-------+
|user_id|event_type|missing|
+-------+----------+-------+
|      1|     click|   NULL|
|      2|      view|   NULL|
+-------+----------+-------+`,
      explanation: 'get_json_object evaluates a path like $.user_id against the string. It always returns a string, even for numbers, and null for missing paths.',
      useCase: 'Quick extraction when you only need one or two fields and do not want to define a schema.',
      tip: 'It is fine for ad-hoc queries but slower and untyped for pipelines. Prefer from_json with a schema when parsing many fields or applying types.',
    },
    {
      id: 'h-012',
      title: 'Flatten nested JSON',
      purpose: 'Parse nested JSON and turn its inner struct and array into flat rows.',
      difficulty: 'Advanced',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import (
    ArrayType,
    DoubleType,
    IntegerType,
    StringType,
    StructField,
    StructType,
)`,
      code: `schema = StructType([
    StructField('customer', StructType([
        StructField('id', IntegerType()),
        StructField('name', StringType()),
        StructField('address', StructType([
            StructField('city', StringType()),
            StructField('country', StringType()),
        ])),
    ])),
    StructField('orders', ArrayType(StructType([
        StructField('order_id', IntegerType()),
        StructField('amount', DoubleType()),
    ]))),
])

payload = (
    '{"customer": {"id": 1, "name": "Alice", '
    '"address": {"city": "Paris", "country": "France"}}, '
    '"orders": [{"order_id": 10, "amount": 250.0}, '
    '{"order_id": 11, "amount": 120.0}]}'
)
df = spark.createDataFrame([(payload,)], ['payload'])
parsed = df.select(F.from_json('payload', schema).alias('data'))

print('Flattened struct fields:')
parsed.select(
    F.col('data.customer.id').alias('customer_id'),
    F.col('data.customer.name').alias('customer_name'),
    F.col('data.customer.address.city').alias('city'),
    F.col('data.customer.address.country').alias('country'),
).show()

print('Exploded order array:')
parsed.select(
    F.col('data.customer.id').alias('customer_id'),
    F.explode('data.orders').alias('order'),
).select('customer_id', 'order.order_id', 'order.amount').show()`,
      input: `payload
{"customer": {"id": 1, "name": "Alice",
              "address": {"city": "Paris", "country": "France"}},
 "orders": [{"order_id": 10, "amount": 250.0},
            {"order_id": 11, "amount": 120.0}]}`,
      output: `Flattened struct fields:
+-----------+-------------+-----+-------+
|customer_id|customer_name| city|country|
+-----------+-------------+-----+-------+
|          1|        Alice|Paris| France|
+-----------+-------------+-----+-------+

Exploded order array:
+-----------+--------+------+
|customer_id|order_id|amount|
+-----------+--------+------+
|          1|      10| 250.0|
|          1|      11| 120.0|
+-----------+--------+------+`,
      explanation: 'from_json returns a nested struct. Dot paths flatten the struct (data.customer.address.city), and explode turns the orders array into rows that are then read as order.order_id and order.amount.',
      useCase: 'Landing raw API JSON in a bronze table, then flattening it into silver tables.',
      tip: 'Define the schema once and reuse it. Matching JSON field names to the schema exactly is what prevents silent nulls.',
    },
    {
      id: 'h-013',
      title: 'Higher-order functions: transform and filter',
      purpose: 'Process each element of an array without exploding or using a UDF.',
      difficulty: 'Advanced',
      imports: 'from pyspark.sql import functions as F',
      code: `df = spark.createDataFrame(
    [(1, [1, 2, 3, 4]), (2, [5, 6])],
    ['id', 'values'],
)

result = df.select(
    'id',
    'values',
    F.transform('values', lambda x: x * 10).alias('times_ten'),
    F.filter('values', lambda x: x > 3).alias('big_values'),
)
result.show()`,
      input: `df
1, [1, 2, 3, 4]
2, [5, 6]`,
      output: `+---+------------+----------------+----------+
| id|      values|       times_ten|big_values|
+---+------------+----------------+----------+
|  1|[1, 2, 3, 4]|[10, 20, 30, 40]|       [4]|
|  2|      [5, 6]|        [50, 60]|    [5, 6]|
+---+------------+----------------+----------+`,
      explanation: 'transform applies the lambda to every element and returns an array of the same length. filter keeps only elements where the lambda is true. Both stay on the row, no explode needed.',
      useCase: 'Cleaning arrays of tags or scores in place, without the cost of a Python UDF.',
      tip: 'These are built-in higher-order functions, not UDFs: they run in the JVM and are much faster than udf(lambda ...).',
    },
    {
      id: 'h-014',
      title: 'Parse, explode and aggregate a JSON payload',
      purpose: 'Go from nested JSON strings to a per-customer revenue summary.',
      difficulty: 'Interview',
      imports: `from pyspark.sql import functions as F
from pyspark.sql.types import (
    ArrayType,
    DoubleType,
    IntegerType,
    StringType,
    StructField,
    StructType,
)`,
      code: `schema = StructType([
    StructField('customer_id', IntegerType()),
    StructField('items', ArrayType(StructType([
        StructField('sku', StringType()),
        StructField('qty', IntegerType()),
        StructField('price', DoubleType()),
    ]))),
])

df = spark.createDataFrame(
    [
        ('{"customer_id": 101, "items": ['
         '{"sku": "A1", "qty": 2, "price": 25.0}, '
         '{"sku": "B2", "qty": 1, "price": 100.0}]}',),
        ('{"customer_id": 102, "items": ['
         '{"sku": "A1", "qty": 4, "price": 25.0}]}',),
    ],
    ['payload'],
)

parsed = df.select(F.from_json('payload', schema).alias('data'))
items = parsed.select('data.customer_id', F.explode('data.items').alias('item'))

result = (
    items.groupBy('customer_id')
    .agg(
        F.count('item.sku').alias('line_items'),
        F.sum(F.round(F.col('item.qty') * F.col('item.price'), 2)).alias('total_revenue'),
    )
    .orderBy('customer_id')
)
result.show()`,
      input: `payload
{"customer_id": 101, "items": [{"sku": "A1", "qty": 2, "price": 25.0},
                               {"sku": "B2", "qty": 1, "price": 100.0}]}
{"customer_id": 102, "items": [{"sku": "A1", "qty": 4, "price": 25.0}]}`,
      output: `+-----------+----------+-------------+
|customer_id|line_items|total_revenue|
+-----------+----------+-------------+
|        101|         2|        150.0|
|        102|         1|        100.0|
+-----------+----------+-------------+`,
      explanation: 'The schema parses the array of item structs. explode turns each item into a row, then groupBy sums qty * price per customer. Nested JSON becomes a normal relational table.',
      useCase: 'Computing order totals from event payloads before writing them to a warehouse.',
      tip: 'Round before summing when you care about exact displayed cents, and watch integer vs double multiplication: qty * price is a double here.',
    },
  ],
};
