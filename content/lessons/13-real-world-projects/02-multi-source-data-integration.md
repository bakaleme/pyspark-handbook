---
title: "Project 2: Multi-Source Data Integration"
summary: Combine CSV, JSON and Parquet sources into one clean customer 360 table.
minutes: 40
level: Project
tags: [project, integration, joins, parquet]
---

## What is it?

An integration pipeline that builds a **customer 360** table from three systems:

- `customers.csv` — the CRM export (may contain duplicate customer rows)
- `orders.json` — the order service events
- `transactions.parquet` — payment records, with a status

**Requirements**

- Deduplicate customers by `customer_id`, keeping the latest `signup_date`.
- Aggregate orders per customer: count, revenue, last order date.
- Aggregate successful transactions per customer.
- Left join everything so that customers with no activity still appear.
- Fill missing metrics with zeros and compute `total_revenue`.
- Write the result to Parquet.

## Why do we need it?

Data rarely arrives as one clean table. A customer's profile lives in a CRM, their orders in
an event stream, their payments in a warehouse. Integration is the job of putting one
business entity back together. The hard parts are grain, duplicates and missing matches, and
that is exactly what this project practices.

## A simple real-world example

Support asks: "How much has Ada spent with us, and when did she last order?" Answering
requires the CRM profile, the order history and the payment history, joined on one key. If
the CRM has a duplicated customer row, the join doubles Ada's revenue. If you use an inner
join, customers with no orders disappear from the report.

## How it works

1. Read each source in its native format.
2. Deduplicate the dimension.
3. Aggregate each fact table to one row per customer.
4. Left join dimension and facts.
5. Fill nulls and compute derived metrics.
6. Write and verify.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">CRM CSV</span><span class="flow-arrow">→ dedupe →</span><span class="flow-box">customers</span></div>
  <div class="flow-row"><span class="flow-box">Orders JSON</span><span class="flow-arrow">→ aggregate →</span><span class="flow-box">order stats</span></div>
  <div class="flow-row"><span class="flow-box">Txns Parquet</span><span class="flow-arrow">→ filter + aggregate →</span><span class="flow-box">txn stats</span></div>
  <div class="flow-row"><span class="flow-box">customers</span><span class="flow-arrow">left join</span><span class="flow-box">order stats</span><span class="flow-arrow">left join</span><span class="flow-box flow-box-accent">customer 360</span></div>
  <figcaption>Aggregate facts before joining so each key is unique on both sides.</figcaption>
</figure>

## PySpark syntax

```python
spark.read.csv(path, header=True, schema=schema)
spark.read.json(path)
spark.read.parquet(path)
df.groupBy("customer_id").agg(F.sum("amount").alias("revenue"))
a.join(b, "customer_id", "left")
df.fillna({"count": 0, "revenue": 0.0})
df.write.mode("overwrite").parquet(path)
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–6 | Imports file helpers, windows, functions and types. |
| 8–13 | Defines the CRM schema, including a real `DateType`. |
| 16 | Declares the pipeline function with all paths as arguments. |
| 17 | Reads customers with the explicit schema. |
| 18 | Window per customer, newest signup first. |
| 19 | Keeps the latest customer row and drops the helper column. |
| 21 | Reads JSON orders and converts the date string to a date. |
| 22 | Reads Parquet transactions; the format carries the schema. |
| 24–28 | One row per customer: order count, revenue, last order. |
| 30–32 | Filters successful payments, then aggregates them. |
| 34–43 | Builds the result in one chain. |
| 36–37 | Left joins keep customers without orders or transactions. |
| 38 | Fills missing metrics so arithmetic does not produce nulls. |
| 39 | Adds total revenue, rounded. |
| 40–42 | Selects the final columns and sorts. |
| 45–46 | Overwrites Parquet output and returns the DataFrame. |
| 49–52 | Creates a temporary directory and four paths. |
| 53–60 | Writes the CRM CSV with a duplicate C-2 row. |
| 62–68 | Writes the orders JSON file. |
| 70–79 | Creates and writes the transactions Parquet source. |
| 81–83 | Runs the pipeline, shows the result, reads it back. |

## Sample input

```text
customers.csv
customer_id,name,city,signup_date
C-1,Ada,Paris,2024-01-01
C-2,Grace,London,2024-01-03
C-2,Grace,London,2024-01-05
C-3,Alan,Rome,2024-02-01

orders.json
{"order_id": 1, "customer_id": "C-1", "amount": 120.5, "order_date": "2024-02-01"}
{"order_id": 2, "customer_id": "C-1", "amount": 80.0, "order_date": "2024-02-10"}
{"order_id": 3, "customer_id": "C-2", "amount": 200.0, "order_date": "2024-03-01"}

transactions.parquet
txn_id | customer_id | amount | txn_time            | status
1      | C-1         | 50.0   | 2024-02-05 10:00:00 | success
2      | C-2         | 20.0   | 2024-03-02 11:00:00 | success
3      | C-1         | 10.0   | 2024-02-06 12:00:00 | failed
```

## Expected output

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

- **Inner joins.** Customers with no orders vanish; use left joins.
- **Joining before aggregating.** Duplicate order rows multiply the customer row.
- **Forgetting the dimension dedupe.** C-2 would appear twice.
- **Counting failed transactions.** Filter status before the aggregate.
- **Leaving null metrics.** `null + 10` is null; fill zeros first.
- **Mismatched types on the join key** (`int` vs `string`), which silently prevents matches.
- **Trusting inference for reference data.** Declare the schema.

## Performance tips

- Broadcast small dimensions; Spark often does it automatically.
- Filter and aggregate facts before the join to shrink the shuffle.
- Select only the needed columns from each source.
- Partition the output by a column used in downstream filters.
- Avoid `collect()`; use `show(5)` while developing.
- If sources are huge, process each fact table separately and union the metrics.

## Interview questions

**1. How do you decide the grain of the result?**

The business entity: here, one row per customer. Every aggregate must be reduced to that grain before the join, and the test asserts the row count.

**2. What happens if two customers rows have different cities?**

With `row_number` ordered by `signup_date desc`, the newest row wins. The rule must be explicit, because `dropDuplicates` would pick arbitrarily.

**3. Why filter transactions by status before aggregating?**

Only successful money counts. Filtering first is also cheaper: less data is shuffled. If you filtered after the join, you could turn the left join into an inner join by accident.

**4. How would you handle a customer that exists in orders but not in customers?**

The left join starts from customers, so that order customer disappears. To keep it, do a full outer join or union a default dimension row. Interviewers often ask this follow-up.

**5. How would you make this pipeline incremental?**

Keep a high-water mark per source, read only new rows, aggregate into the existing table with a merge on `customer_id`, and store the watermark atomically.

**6. How would you detect bad integration output?**

Row count equals the customer count, the key is unique, totals match the sum of source facts, and no required column is null.

## Practice exercises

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

Multi-source integration is: read each format, reduce each source to the target grain, join on a clean key, and fill the gaps that left joins create. The customer 360 table is one of the most common deliverables in a data team, and this pipeline is its smallest complete version.

See also [Chain three joins](../../cookbook.html#e-013) — to chain several joins across sources.
