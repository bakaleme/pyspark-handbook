---
title: Partitioned Writes
summary: Write one folder per value with partitionBy, so later reads can skip data they do not need.
minutes: 15
level: Intermediate
tags: [spark, data-sources, partitioning, parquet, writes]
---

## What is it?

**Partitioned writes** split the output into folders, one folder per value of a column.

```python
df.write.partitionBy("country").parquet(path)
```

creates:

```text
path/country=US/part-....parquet
path/country=IN/part-....parquet
path/country=DE/part-....parquet
```

The column value is encoded in the folder name.

## Why do we need it?

Most analytical queries touch a small slice of the data: one day, one country, one
status. If the data is split by those columns, Spark can read only the matching folders.
This is called **partition pruning** and it can turn a full scan into a tiny read.

Partitions also make rewrites safe: you can replace one day without touching the rest.

## A simple real-world example

An orders table grows by 50 GB per month. Analysts almost always filter by
`order_date`. If you write with `partitionBy("order_date")`, a query for one day reads
one folder instead of the whole table.

Writing by `customer_id` would be a mistake: millions of tiny folders.

## How it works

```diagram
{"name": "partitions", "caption": "A partitioned write creates one directory per value, and a filtered read touches only the matching directories.", "alt": "A DataFrame split into three partition folders by country, with a filter reading only one folder."}
```

- Spark takes each row, computes the partition columns and writes it into the matching
  folder.
- The partition columns are removed from the files and stored in the folder path.
- Reading the root path puts them back as normal columns.
- One folder per distinct combination. A column with 10,000 values creates at least
  10,000 folders.
- Dynamic partition overwrite replaces only the folders present in the new data.

## PySpark syntax

```python
df.write.mode("overwrite").partitionBy("country").parquet(path)
df.write.mode("append").partitionBy("order_date", "status").parquet(path)

# control files per partition
df.write.option("maxRecordsPerFile", 100000).partitionBy("order_date").parquet(path)

# read back; partition columns appear automatically
spark.read.parquet(path).filter("country = 'US'")
```

## Commonly used code

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "orders")

orders = spark.createDataFrame(
    [
        (1, 100.0, "US", "2024-01-15"),
        (2, 50.0, "US", "2024-01-16"),
        (3, 75.0, "IN", "2024-01-15"),
        (4, 20.0, "DE", "2024-01-16"),
    ],
    ["order_id", "amount", "country", "order_date"],
)

orders.write.mode("overwrite").partitionBy("country").parquet(path)

back = spark.read.parquet(path)
back.filter(F.col("country") == "US").show()
back.filter(F.col("country") == "US").explain()
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 18 | Writes one folder per country, replacing the old output. |
| 20 | Reads the root; Spark discovers the partition folders and columns. |
| 21 | Reads and prints only the US rows. |
| 22 | Shows the plan; a `PartitionFilters` entry proves pruning. |

## Sample input

```text
order_id | amount | country | order_date
1        | 100.0  | US      | 2024-01-15
2        | 50.0   | US      | 2024-01-16
3        | 75.0   | IN      | 2024-01-15
4        | 20.0   | DE      | 2024-01-16
```

## Expected output

```output
orders/
  country=DE/part-....parquet
  country=IN/part-....parquet
  country=US/part-....parquet

+--------+------+-------+----------+
|order_id|amount|country|order_date|
+--------+------+-------+----------+
|       1| 100.0|     US|2024-01-15|
|       2|  50.0|     US|2024-01-16|
+--------+------+-------+----------+

== Physical Plan ==
... PartitionFilters: [isnotnull(country), (country = US)]
```

## Common mistakes

- **Partitioning by a high-cardinality column**: `customer_id` or `order_id` creates
  millions of folders.
- **Partitioning by a column used with a function**: `filter(year(order_date) == 2024)`
  cannot prune. Filter on the raw column.
- **Forgetting dynamic overwrite**: a one-day update rewrites every partition.
- **Creating tiny files**: each partition gets its own files. Compact them.
- **Partitioning a small table**: overhead without benefit.
- **Leaving the partition column in the file too**: Spark handles it, but double columns
  confuse later merges.

## Performance tips

- Partition on columns used in `WHERE` clauses, with tens to thousands of values.
- Aim for files of 128 MB to 1 GB inside each partition.
- Combine with bucketing or sorting for repeated joins.
- Use `maxRecordsPerFile` to cap file size.
- Check the plan: look for `PartitionFilters`, not just a post-scan filter.

## Interview questions

1. What is partition pruning and why does it help?
2. Why is partitioning by `customer_id` usually a bad idea?
3. What is dynamic partition overwrite?
4. Where are partition columns stored in the files?
5. Which filter prevents pruning: `country = 'US'` or `upper(country) = 'US'`?

## Practice exercises

```quiz
{
  "question": "Which column is the best partition key for a large orders table?",
  "options": ["order_id", "amount", "order_date", "customer_email"],
  "answer": 2,
  "explanation": "order_date has a moderate number of values and is commonly used in filters, so pruning pays off."
}
```

```exercise
{
  "title": "Write orders by date",
  "prompt": "Write orders partitioned by order_date with overwrite, then read only 2024-01-15.",
  "starter": "orders.write...\n# read one day here",
  "solution": "orders.write.mode(\"overwrite\").partitionBy(\"order_date\").parquet(path)\none_day = spark.read.parquet(path).filter(\"order_date = '2024-01-15'\")\none_day.show()",
  "explanation": "The filter on the partition column lets Spark read just that folder."
}
```

## Summary

Partitioned writes turn column values into folders. They make filtered reads cheap and
single-partition rewrites safe. Choose low-to-medium cardinality columns that queries
filter on, and keep the files inside each partition reasonably large.

See also [Write a partitioned table with partitionBy](../../cookbook.html#i-007) — to write a partitioned table by a column.
