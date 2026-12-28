---
title: Partitioned Writes
summary: Write one folder per value with partitionBy, so later reads can skip data they do not need.
minutes: 15
level: Intermediate
tags: [spark, data-sources, partitioning, parquet, writes]
---

## What is it?

**Partitioned writes** split the output into folders, one folder per value of a column. `df.write.partitionBy("country").parquet(path)` creates folders like `country=US/part-....parquet` and `country=IN/part-....parquet`. The column value is encoded in the folder name.

## Example

An orders table grows by 50 GB per month and analysts almost always filter by `order_date`. With `partitionBy("order_date")`, a one-day query reads one folder instead of the whole table. Partitioning by `customer_id` would create millions of tiny folders.

## How it works

```diagram
{"name": "partitions", "caption": "A partitioned write creates one directory per value, and a filtered read touches only the matching directories.", "alt": "A DataFrame split into three partition folders by country, with a filter reading only one folder."}
```

- Spark computes the partition columns for each row and writes it into the matching folder.
- The partition columns are removed from the files and stored in the folder path; reading the root path puts them back as normal columns.
- One folder per distinct combination: a column with 10,000 values creates at least 10,000 folders. Choose columns with tens to thousands of values that queries filter on.
- Filter on the raw partition column so Spark can prune folders: `country = 'US'` works, `upper(country) = 'US'` does not.
- Dynamic partition overwrite replaces only the folders present in the new data.

## Code

Input: four orders across three countries.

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

| Line | What it does |
| --- | --- |
| 1-3 | Imports file helpers and Spark functions. |
| 5-6 | Creates a temp folder and the output path. |
| 8-16 | Creates four orders across three countries. |
| 18 | Writes one folder per country, replacing the old output. |
| 20 | Reads the root; Spark discovers the partition folders and columns. |
| 21 | Reads and prints only the US rows. |
| 22 | Shows the plan; a `PartitionFilters` entry proves pruning. |

Expected output:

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

- **Partitioning by a high-cardinality column** such as `customer_id` or `order_id` creates millions of folders.
- **Filtering on a function** such as `year(order_date) == 2024` prevents partition pruning.
- **Forgetting dynamic overwrite.** A one-day update rewrites every partition.
- **Partitioning a small table.** It adds overhead without benefit.

## Practice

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

Partitioned writes turn column values into folders. They make filtered reads cheap and single-partition rewrites safe. Choose low-to-medium cardinality columns that queries filter on, and keep the files inside each partition reasonably large.

See also [Write a partitioned table with partitionBy](../../cookbook.html#i-007) — to write a partitioned table by a column.
