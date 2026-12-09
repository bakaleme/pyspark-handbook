---
title: Multiple Aggregations
summary: Compute many metrics in one pass instead of many separate jobs.
minutes: 11
level: Beginner
tags: [pyspark, aggregation, optimization]
---

## What is it?

`agg` accepts several aggregate expressions at once. Each expression is computed over the same groups in the same pass:

```python
df.groupBy("status").agg(
    F.count("*").alias("n"),
    F.sum("amount").alias("revenue"),
    F.round(F.avg("amount"), 2).alias("avg_amount"),
)
```

You can apply several functions to the same column, or one function to several columns.

Three aggregators collect values into an array per group:

- `F.collect_list(col)` gathers every value into an array, duplicates included. It is Spark's equivalent of MySQL's `GROUP_CONCAT`, except the result is a real array, not a comma-joined string.
- `F.collect_set(col)` does the same but keeps only distinct values.
- **`F.collect_union(array_col)` (Spark 4.3)** merges array columns across the rows of a group into one array with no duplicate elements.

Two reshaping operations pair with `groupBy`: `pivot` turns distinct values of a column into output columns, and `unpivot` does the reverse — melting value columns into rows.

## Why do we need it?

Each separate action (`df.agg(...)`, then `df.agg(...)` again) re-scans and re-shuffles the data. Combining metrics into one `agg` means one plan, one shuffle and one set of results. On large data that can be several times faster, and it keeps all metrics consistent because they are computed from the same snapshot.

## A simple real-world example

A daily report needs, per order status:

- number of orders,
- revenue,
- average, minimum and maximum order value,
- number of distinct customers.

Six metrics, one `groupBy().agg()`.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">orders (many rows)</span><span class="flow-arrow">→ groupBy(status).agg(6 metrics) →</span><span class="flow-box flow-box-accent">1 row per status, 6 metric columns</span></div>
  <div class="flow-row"><span class="flow-box">6 separate actions</span><span class="flow-arrow">→</span><span class="flow-box">6 scans + 6 shuffles</span></div>
  <figcaption>One aggregation shares the shuffle; separate actions repeat the work.</figcaption>
</figure>

1. `groupBy` defines the keys.
2. Each aggregate expression is added to the same aggregate operator.
3. Spark shuffles once by key.
4. Partial aggregates are computed per partition, then merged.
5. The output has one row per key and one column per expression.

## PySpark syntax

```python
from pyspark.sql import functions as F

# Many metrics on one key
df.groupBy("status").agg(
    F.count("*").alias("n"),
    F.sum("amount").alias("total"),
    F.avg("amount").alias("avg"),
)

# Same column, several functions
df.groupBy("department").agg(
    F.min("salary").alias("min_salary"),
    F.max("salary").alias("max_salary"),
    F.avg("salary").alias("avg_salary"),
)

# Dict form: one function per column
df.groupBy("status").agg({"amount": "sum", "order_id": "count"})

# Collect values into an array per group
df.groupBy("status").agg(F.collect_list("order_id").alias("order_ids"))   # like GROUP_CONCAT, but an array
df.groupBy("status").agg(F.collect_set("customer_id").alias("customers")) # distinct values

# Spark 4.3: merge array columns per group, elements deduplicated
df.groupBy("customer_id").agg(F.collect_union("tags").alias("all_tags"))

# Pivot: one output column per distinct month value
df.groupBy("status").pivot("month").agg(F.sum("amount"))
df.groupBy("status").pivot("month", ["2024-01", "2024-02"]).agg(F.sum("amount"))  # explicit values

# Unpivot (wide -> long): melt jan/feb/mar into variable/value columns
df.unpivot(["customer_id"], ["jan", "feb", "mar"], "month", "amount")
df.unpivot(ids=["customer_id"], values=["jan", "feb", "mar"],
           variableColumnName="month", valueColumnName="amount")
```

Prefer expressions with aliases for anything beyond two metrics. Prefer `df.unpivot(ids, values, variableColumnName, valueColumnName)` over hand-written `stack(...)` expressions: it names the id columns, the value columns and the two output columns explicitly, so nothing is hidden in a positional array literal.

## Commonly used code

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

## Line-by-line explanation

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
| 19-22 | Creates two tag arrays for customer 1 and merges them with Spark 4.3 `collect_union` — `b` appears once (sorted only for a stable display). |
| 23 | Shows the merged `all_tags` array. |
| 25-28 | Creates monthly amounts, with January appearing twice. |
| 29 | Pivots months into columns with explicit values, summing January to 15.0. |
| 30 | Shows the wide pivoted table. |
| 31 | Unpivots it back to long form: one row per month, `month` and `amount` columns. |

## Sample input

```text
order_id | customer_id | amount | status
O-1      | 7           | 59.90  | paid
O-2      | 3           | 120.00 | paid
O-3      | 7           | 20.00  | new
O-4      | 9           | 45.50  | paid

tagged:  (1, ["a", "b"]), (1, ["b", "c"])
monthly: ("2024-01", 10.0), ("2024-02", 20.0), ("2024-01", 5.0)
```

## Expected output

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

- **Running one action per metric**: slower and can be inconsistent if the data changes between runs.
- **Reusing the same alias** for two metrics: later references become ambiguous.
- **Assuming `avg` is already rounded**: it is a raw double.
- **Using the dict form for two functions on one column**: a dict cannot hold both. Use expressions.
- **Forgetting that `countDistinct` is expensive** compared with `count`.
- **Aggregating after a join that multiplied rows**: the metrics are inflated.
- **Expecting `collect_list` to deduplicate**: it keeps duplicates in arrival order. Use `collect_set` for distinct values, or Spark 4.3 `collect_union` to merge array columns with elements deduplicated.
- **Calling `pivot(col)` without values on every run**: Spark must first collect the distinct pivot values in a separate job. Pass `pivot(col, ["2024-01", "2024-02"])` when you know them.
- **Mismatching `unpivot` column names**: every name in `values` must exist exactly as written (pivot columns are named after their values, hyphens included).

## Performance tips

- One `agg` with many expressions is the main optimization here.
- Filter and select before grouping.
- Use `approx_count_distinct` when an estimate is enough.
- Watch for skewed keys that make one group huge.
- Round late: keep full precision through the metrics, round for display.
- Give `pivot` its values explicitly to skip the extra distinct-values job.
- Reshape with `df.unpivot(...)` instead of hand-written `stack()` expressions: same plan, far clearer lineage.

## Interview questions

1. Why is one `agg` with six metrics faster than six actions?
2. Can you apply two different functions to the same column? How?
3. What are the limits of the dict form?
4. How do you count distinct values per group?
5. How does a join before aggregation affect your metrics?
6. How is `collect_list` like MySQL `GROUP_CONCAT`, and how do `collect_set` and Spark 4.3 `collect_union` differ from it?
7. When do you use `pivot`, and what does `df.unpivot(ids, values, variableColumnName, valueColumnName)` do instead of a hand-written `stack()`?

## Practice exercises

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

Put every metric for the same grouping into one `agg` call. You get one shuffle, one scan and consistent numbers, with clear aliases for each result. Use the dict form only for simple cases. Collect values per group with `collect_list` (Spark's array-valued `GROUP_CONCAT`), `collect_set`, or Spark 4.3 `collect_union` for array columns; reshape with `pivot` (pass values explicitly) and modern `df.unpivot(...)` instead of hand-written `stack()`. Runnable versions: [Merge arrays per group without duplicates with collect_union](../../cookbook.html#n-008) and [Unpivot wide columns to tall rows with DataFrame.unpivot](../../cookbook.html#n-013) in the PySpark Cookbook.
