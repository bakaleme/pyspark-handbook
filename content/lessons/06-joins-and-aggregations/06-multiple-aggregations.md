---
title: Multiple Aggregations
summary: Compute many metrics in one pass instead of many separate jobs.
minutes: 11
level: Beginner
tags: [pyspark, aggregation, optimization]
---

## What is it?

`agg` accepts several aggregate expressions at once and computes them over the same groups in the same pass. You can apply several functions to one column, or one function to several columns. `collect_list` gathers every value into an array, `collect_set` keeps only distinct values, and Spark 4.3 `collect_union` merges array columns across a group with duplicates removed. `pivot` turns distinct values of a column into output columns, and `unpivot` melts value columns back into rows.

## Example

A daily report needs, per order status, the number of orders, revenue, average, minimum and maximum order value, and the number of distinct customers. Six metrics, one `groupBy().agg()`.

## How it works

1. `groupBy` defines the keys.
2. Each aggregate expression is added to the same aggregate operator.
3. Spark shuffles once by key.
4. Partial aggregates are computed per partition, then merged.
5. The output has one row per key and one column per expression.

## Code

Input: four orders, two tag arrays for one customer, and three monthly amounts.

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", 7, 59.90, "paid"), ("O-2", 3, 120.00, "paid"),
     ("O-3", 7, 20.00, "new"), ("O-4", 9, 45.50, "paid")],
    ["order_id", "customer_id", "amount", "status"],
)
report = orders.groupBy("status").agg(
    F.count("*").alias("n_orders"),
    F.sum("amount").alias("revenue"),
    F.round(F.avg("amount"), 2).alias("avg_amount"),
    F.min("amount").alias("min_amount"),
    F.max("amount").alias("max_amount"),
    F.countDistinct("customer_id").alias("customers"),
    F.collect_list("order_id").alias("order_ids"),
)
report.orderBy("status").show()

tagged = spark.createDataFrame(
    [(1, ["a", "b"]), (1, ["b", "c"])],
    ["customer_id", "tags"],
)
tagged.groupBy("customer_id").agg(F.sort_array(F.collect_union("tags")).alias("all_tags")).show()

monthly = spark.createDataFrame(
    [("2024-01", 10.0), ("2024-02", 20.0), ("2024-01", 5.0)],
    ["month", "amount"],
)
pivoted = monthly.groupBy().pivot("month", ["2024-01", "2024-02"]).agg(F.sum("amount"))
pivoted.show()
pivoted.unpivot([], ["2024-01", "2024-02"], "month", "amount").show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-7 | Creates four orders across two statuses. |
| 8 | Groups by status and starts the aggregate list. |
| 9 | Counts orders per status. |
| 10 | Sums revenue per status. |
| 11 | Averages and rounds the order value. |
| 12 | Finds the smallest order per status. |
| 13 | Finds the largest order per status. |
| 14 | Counts distinct customers per status. |
| 15 | Collects the order ids per status into an array (`collect_list`). |
| 16 | Closes the aggregate list. |
| 17 | Sorts the report by status and shows it. |
| 19-22 | Creates two tag arrays for customer 1 and merges them with Spark 4.3 `collect_union`; `b` appears once (sorted only for a stable display). |
| 23 | Shows the merged `all_tags` array. |
| 25-28 | Creates monthly amounts, with January appearing twice. |
| 29 | Pivots months into columns with explicit values, summing January to 15.0. |
| 30 | Shows the wide pivoted table. |
| 31 | Unpivots it back to long form: one row per month, `month` and `amount` columns. |

Expected output:

```output
+------+--------+-------+----------+----------+----------+---------+---------------+
|status|n_orders|revenue|avg_amount|min_amount|max_amount|customers|      order_ids|
+------+--------+-------+----------+----------+----------+---------+---------------+
|   new|       1|   20.0|      20.0|      20.0|      20.0|        1|          [O-3]|
|  paid|       3|  225.4|     75.13|      45.5|     120.0|        3|[O-1, O-2, O-4]|
+------+--------+-------+----------+----------+----------+---------+---------------+

+-----------+---------+
|customer_id| all_tags|
+-----------+---------+
|          1|[a, b, c]|
+-----------+---------+

+-------+-------+
|2024-01|2024-02|
+-------+-------+
|   15.0|   20.0|
+-------+-------+

+-------+------+
|  month|amount|
+-------+------+
|2024-01|  15.0|
|2024-02|  20.0|
+-------+------+
```

## Common mistakes

- **Running one action per metric.** Separate actions repeat scans and shuffles, and the numbers can disagree if data changes between runs.
- **Using the dict form for two functions on one column.** A dict holds one function per column; use expressions.
- **Expecting `collect_list` to deduplicate.** It keeps duplicates in arrival order; use `collect_set`, or Spark 4.3 `collect_union` to merge array columns.
- **Calling `pivot(col)` without values.** Spark runs an extra job to collect distinct values; pass the known list.

## Practice

```quiz
{
  "question": "How many shuffles does one groupBy(\"k\").agg(sum(\"a\"), avg(\"a\"), max(\"a\")) need?",
  "options": ["One per metric, so three", "One aggregation, so one shuffle", "None", "Two, one for sum and one for the rest"],
  "answer": 1,
  "explanation": "All expressions share the same grouping, so Spark does one shuffle and computes every metric from it."
}
```

```exercise
{
  "title": "One-pass department report",
  "prompt": "Per department, compute headcount, average salary rounded to 2 decimals, and the minimum and maximum salary in a single agg.",
  "starter": "from pyspark.sql import functions as F\n\nresult = employees.groupBy(\"department\").agg(",
  "solution": "from pyspark.sql import functions as F\n\nresult = employees.groupBy(\"department\").agg(\n    F.count(\"*\").alias(\"headcount\"),\n    F.round(F.avg(\"salary\"), 2).alias(\"avg_salary\"),\n    F.min(\"salary\").alias(\"min_salary\"),\n    F.max(\"salary\").alias(\"max_salary\"),\n)",
  "explanation": "Four expressions in one agg share a single shuffle and produce four metric columns per department."
}
```

## Summary

Put every metric for the same grouping into one `agg` call: one shuffle, one scan and consistent numbers. Use aliases, keep the dict form for simple cases, and reshape with `pivot` and `unpivot` as needed.

See also [Merge arrays per group without duplicates with collect_union](../../cookbook.html#n-008) and [Unpivot wide columns to tall rows with DataFrame.unpivot](../../cookbook.html#n-013) in the PySpark Cookbook.
