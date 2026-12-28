---
title: Partition Pruning
summary: Skip whole partition folders at read time, including dynamic pruning during joins.
minutes: 14
level: Intermediate
tags: [spark, performance, partitioning, pruning, parquet]
---

## What is it?

**Partition pruning** skips data files because a filter excludes their partition. If a table is written with `partitionBy("order_date")`, a query for one date reads only that date's folder.

## Example

A table stores 3 years of orders partitioned by `order_date`, about 1,000 folders. A dashboard queries yesterday, so pruning reads one folder instead of 1,000 and the query takes seconds instead of minutes.

## How it works

```diagram
{"name": "partitions", "caption": "A filter on the partition column lets Spark read only the matching folders.", "alt": "Three date partition folders with a filter selecting one of them."}
```

- The partition column is stored in the folder path, not in the files.
- Spark lists the folders, reads the partition values and keeps only matching ones.
- The plan shows `PartitionFilters` on the scan.
- **Dynamic partition pruning (DPP)** happens during a join: the small side is read first, its partition keys are collected, and the big side prunes at runtime.
- DPP is controlled by `spark.sql.optimizer.dynamicPartitionPruning.enabled` (default true).

## Code

The input is three orders on three dates.

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
path = os.path.join(tmp, "orders")

data = [
    (1, 10.0, "2024-01-15"),
    (2, 20.0, "2024-01-16"),
    (3, 30.0, "2024-02-01"),
]
df = spark.createDataFrame(data, ["order_id", "amount", "order_date"])
df.write.mode("overwrite").partitionBy("order_date").parquet(path)

orders = spark.read.parquet(path)
one_day = orders.filter(F.col("order_date") == "2024-01-15")
one_day.explain()
one_day.show()
```

| Line | What it does |
| --- | --- |
| 1-3 | Imports `os`, `tempfile` and the functions module as `F`. |
| 5-6 | Creates a temporary directory and output path. |
| 8-13 | Builds rows for three dates and creates the orders DataFrame. |
| 14 | Writes one folder per date. |
| 16 | Reads the partitioned table. |
| 17 | Filters on the partition column with a raw comparison. |
| 18 | Shows `PartitionFilters` in the plan, proving that folders are skipped. |
| 19 | Shows the matching rows. |

Expected output:

```output
+--------+------+----------+
|order_id|amount|order_date|
+--------+------+----------+
|       1|  10.0|2024-01-15|
+--------+------+----------+

== Physical Plan ==
... Scan parquet ...
    PartitionFilters: [isnotnull(order_date), (order_date = 2024-01-15)]
```

## Common mistakes

- **Wrapping the partition column in a function**: `year(order_date) = 2024` blocks pruning. Use a range.
- **Filtering after an aggregation**: pruning happens at the scan, so filter before.
- **Partitioning by a column no query filters on**: no pruning benefit.
- **Assuming DPP always runs**: check the plan and the join shape.

## Practice

```quiz
{
  "question": "Which filter allows partition pruning on a table partitioned by order_date?",
  "options": ["year(order_date) == 2024", "order_date between '2024-01-01' and '2024-01-31'", "substring(order_date, 1, 4) == '2024'", "to_date(order_date) > '2024-01-01'"],
  "answer": 1,
  "explanation": "A range on the raw partition column can be matched against folder values; function calls cannot."
}
```

```exercise
{
  "title": "Query one month safely",
  "prompt": "Filter a table partitioned by order_date to January 2024 in a way that prunes.",
  "starter": "result = df.filter(...)",
  "solution": "result = df.filter((F.col(\"order_date\") >= \"2024-01-01\") & (F.col(\"order_date\") < \"2024-02-01\"))\nresult.explain()",
  "explanation": "The range compares the raw partition column, so Spark keeps only January folders."
}
```

## Summary

Partition pruning skips folders a query does not need. Filter on the raw partition column, keep the layout aligned with query patterns, and check for `PartitionFilters` in the plan.

See also [Partition pruning](../../cookbook.html#j-009).
