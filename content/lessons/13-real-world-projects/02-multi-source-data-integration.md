---
title: "Project 2: Multi-Source Data Integration"
summary: Combine CSV, JSON and Parquet sources into one clean customer 360 table.
minutes: 40
level: Project
tags: [project, integration, joins, parquet]
---

## What is it?

An integration pipeline that builds a **customer 360** table from a CRM `customers.csv` (which may have duplicate rows), `orders.json` and payment `transactions.parquet`. Deduplicate customers by `customer_id` (latest `signup_date`); aggregate orders per customer (count, revenue, last order date) and successful transactions; left join so customers with no activity appear; fill missing metrics with zeros, compute `total_revenue` and write Parquet.

## Example

Support asks how much Ada has spent and when she last ordered. The answer joins CRM profile, order history and payment history on one key; a duplicate CRM row doubles Ada's revenue, and an inner join drops customers with no orders.

## How it works

1. Read each source in its native format.
2. Deduplicate the dimension and aggregate each fact table to one row per customer.
3. Left join, fill nulls and compute derived metrics.
4. Write Parquet and verify.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">CRM CSV</span><span class="flow-arrow">→ dedupe →</span><span class="flow-box">customers</span></div>
  <div class="flow-row"><span class="flow-box">Orders JSON</span><span class="flow-arrow">→ aggregate →</span><span class="flow-box">order stats</span></div>
  <div class="flow-row"><span class="flow-box">Txns Parquet</span><span class="flow-arrow">→ filter + aggregate →</span><span class="flow-box">txn stats</span></div>
  <div class="flow-row"><span class="flow-box">customers</span><span class="flow-arrow">left join</span><span class="flow-box">order stats</span><span class="flow-arrow">left join</span><span class="flow-box flow-box-accent">customer 360</span></div>
  <figcaption>Aggregate facts before joining so each key is unique on both sides.</figcaption>
</figure>

## Code

```python
import os
import tempfile

from pyspark.sql import Window
from pyspark.sql import functions as F
from pyspark.sql import types as T

CUSTOMERS_SCHEMA = T.StructType([
    T.StructField("customer_id", T.StringType()),
    T.StructField("name", T.StringType()),
    T.StructField("city", T.StringType()),
    T.StructField("signup_date", T.DateType()),
])


def integrate(spark, customers_path, orders_path, transactions_path, output_path):
    customers_raw = spark.read.csv(customers_path, header=True, schema=CUSTOMERS_SCHEMA)
    w = Window.partitionBy("customer_id").orderBy(F.col("signup_date").desc())
    customers = customers_raw.withColumn("rn", F.row_number().over(w)).filter("rn = 1").drop("rn")

    orders = spark.read.json(orders_path).withColumn("order_date", F.to_date("order_date"))
    transactions = spark.read.parquet(transactions_path)

    order_stats = orders.groupBy("customer_id").agg(
        F.count("*").alias("order_count"),
        F.sum("amount").alias("order_revenue"),
        F.max("order_date").alias("last_order_date"),
    )

    txn_stats = transactions.filter(F.col("status") == "success").groupBy("customer_id").agg(
        F.sum("amount").alias("txn_revenue")
    )

    result = (
        customers
        .join(order_stats, "customer_id", "left")
        .join(txn_stats, "customer_id", "left")
        .fillna({"order_count": 0, "order_revenue": 0.0, "txn_revenue": 0.0})
        .withColumn("total_revenue", F.round(F.col("order_revenue") + F.col("txn_revenue"), 2))
        .select("customer_id", "name", "city", "order_count", "order_revenue",
                "txn_revenue", "total_revenue", "last_order_date")
        .orderBy("customer_id")
    )

    result.write.mode("overwrite").parquet(output_path)
    return result


with tempfile.TemporaryDirectory() as tmp:
    customers_path = os.path.join(tmp, "customers.csv")
    orders_path = os.path.join(tmp, "orders.json")
    transactions_path = os.path.join(tmp, "transactions.parquet")
    output_path = os.path.join(tmp, "customer_360")

    with open(customers_path, "w") as handle:
        handle.write(
            "customer_id,name,city,signup_date\n"
            "C-1,Ada,Paris,2024-01-01\n"
            "C-2,Grace,London,2024-01-03\n"
            "C-2,Grace,London,2024-01-05\n"
            "C-3,Alan,Rome,2024-02-01\n"
        )

    with open(orders_path, "w") as handle:
        handle.write(
            '{"order_id": 1, "customer_id": "C-1", "amount": 120.5, "order_date": "2024-02-01"}\n'
            '{"order_id": 2, "customer_id": "C-1", "amount": 80.0, "order_date": "2024-02-10"}\n'
            '{"order_id": 3, "customer_id": "C-2", "amount": 200.0, "order_date": "2024-03-01"}\n'
        )

    transactions = spark.createDataFrame(
        [
            (1, "C-1", 50.0, "2024-02-05 10:00:00", "success"),
            (2, "C-2", 20.0, "2024-03-02 11:00:00", "success"),
            (3, "C-1", 10.0, "2024-02-06 12:00:00", "failed"),
        ],
        ["txn_id", "customer_id", "amount", "txn_time", "status"],
    )
    transactions.write.mode("overwrite").parquet(transactions_path)

    result = integrate(spark, customers_path, orders_path, transactions_path, output_path)
    result.show()
    print("rows written:", spark.read.parquet(output_path).count())
```

| Line | What it does |
| --- | --- |
| 1-2, 4-6 | Imports file helpers, windows, functions and types. |
| 8-13 | Defines the CRM schema, including a real `DateType`. |
| 16 | Declares the pipeline function with all paths as arguments. |
| 17 | Reads customers with the explicit schema. |
| 18-19 | Picks the latest customer row per key with `row_number()`. |
| 21-22 | Reads JSON orders (converting the date to a date) and Parquet transactions. |
| 24-28 | Aggregates orders to one row per customer: count, revenue and last order date. |
| 30-32 | Filters successful payments, then aggregates them. |
| 34-43 | Joins customers to both fact tables, fills nulls, computes total revenue, selects and sorts. |
| 45-46 | Overwrites Parquet output and returns the result. |
| 49-53 | Creates a temporary directory and four paths. |
| 55-62 | Writes the CRM CSV with a duplicate C-2 row. |
| 64-69 | Writes the orders JSON file. |
| 71-79 | Creates and writes the transactions Parquet source. |
| 81-83 | Runs the pipeline, shows the result and reads it back. |

Expected output:

```output
+-----------+-----+------+-----------+-------------+-----------+-------------+---------------+
|customer_id| name|  city|order_count|order_revenue|txn_revenue|total_revenue|last_order_date|
+-----------+-----+------+-----------+-------------+-----------+-------------+---------------+
|        C-1|  Ada| Paris|          2|        200.5|       50.0|        250.5|     2024-02-10|
|        C-2|Grace|London|          1|        200.0|       20.0|        220.0|     2024-03-01|
|        C-3| Alan|  Rome|          0|          0.0|        0.0|          0.0|           NULL|
+-----------+-----+------+-----------+-------------+-----------+-------------+---------------+
rows written: 3
```

## Common mistakes

- Using inner joins, so customers with no orders vanish.
- Joining before aggregating, so duplicate order rows multiply the customer row.
- Forgetting to deduplicate the dimension, so C-2 appears twice.
- Leaving null metrics before arithmetic, since `null + 10` is null.

## Practice

```quiz
{
  "question": "After joining orders to customers with a left join on orders, one order has no matching customer. What happens to it?",
  "options": ["It is dropped", "It is kept with null customer columns", "It raises an AnalysisException", "It is duplicated"],
  "answer": 1,
  "explanation": "A left join keeps every left-side row and fills the missing right side with nulls, which is why you can filter for unmatched rows."
}
```

```exercise
{
  "title": "Find customers with no orders",
  "prompt": "Using the customers and orders DataFrames, return only customers who never placed an order.",
  "starter": "result = customers.join(orders, 'customer_id', 'left_anti')",
  "solution": "result = customers.join(orders, 'customer_id', 'left_anti')\nresult.show()",
  "explanation": "left_anti keeps rows from the left DataFrame that have no match on the right, which is exactly the 'no orders' set."
}
```

Tests for the pipeline (assuming `integrate` lives in `integration.py`):

```python
import pytest
from pyspark.sql import SparkSession

from integration import integrate


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-integration")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def test_customer_360(spark, tmp_path):
    customers = tmp_path / "customers.csv"
    customers.write_text(
        "customer_id,name,city,signup_date\n"
        "C-1,Ada,Paris,2024-01-01\n"
        "C-1,Ada,Paris,2024-01-05\n"
        "C-2,Grace,London,2024-02-01\n"
    )
    orders = tmp_path / "orders.json"
    orders.write_text(
        '{"order_id": 1, "customer_id": "C-1", "amount": 100.0, "order_date": "2024-02-01"}\n'
    )
    txns = tmp_path / "transactions.parquet"
    spark.createDataFrame(
        [(1, "C-1", 20.0, "2024-02-02 10:00:00", "success")],
        ["txn_id", "customer_id", "amount", "txn_time", "status"],
    ).write.parquet(str(txns))

    result = integrate(spark, str(customers), str(orders), str(txns), str(tmp_path / "out"))
    rows = {row["customer_id"]: row for row in result.collect()}

    assert result.count() == 2
    assert rows["C-1"]["order_count"] == 1
    assert rows["C-1"]["total_revenue"] == pytest.approx(120.0)
    assert rows["C-2"]["order_count"] == 0
    assert rows["C-2"]["last_order_date"] is None
```

Run with `pytest -q`. Add a test for a duplicated order row and confirm it does not double revenue.

## Summary

Multi-source integration reads each format, reduces each source to the target grain, joins on a clean key and fills the gaps left joins create. This is the smallest complete customer 360 pipeline.

See also [Chain three joins](../../cookbook.html#e-013) — to chain several joins across sources.
