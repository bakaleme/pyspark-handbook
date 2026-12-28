---
title: "Project 3: Window Functions Analytics"
summary: Rank products, keep top N per category, and compute month-over-month growth.
minutes: 35
level: Project
tags: [project, window-functions, analytics]
---

## What is it?

An analytics project built entirely with window functions: rank products inside each category by revenue, keep the top N per category, and compute month-over-month growth per category.

**Requirements**

- Load sales with `sale_id`, `product`, `category`, `sale_date`, `amount`.
- Aggregate revenue per product and category.
- Rank with `dense_rank`, breaking ties by product name.
- Return at most `top_n` products per category (default 3).
- Compute monthly revenue per category and growth versus the previous month, sorted for reproducibility.

## Example

A category manager asks which products lead each category and whether the category is growing. The first question is a rank per partition; the second is a `lag` over monthly totals, so one sales table answers both.

## How it works

1. Build and type the sales data.
2. Aggregate to product level, rank inside `category` and filter to top N.
3. Aggregate to category/month and compare each month with the previous one using `lag`.

```diagram
{"name": "partitions", "caption": "The window splits sales by category; ranking and running calculations restart in each partition.", "alt": "Sales rows split into category partitions, each processed with its own window"}
```

The window matters more than the function: `partitionBy("category")` restarts the rank per category, and `orderBy("month")` gives `lag` a meaningful previous row.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F


def build_sales(spark):
    sales = spark.createDataFrame(
        [
            (1, "Laptop", "Electronics", "2024-01-05", 1200.0),
            (2, "Phone", "Electronics", "2024-01-06", 800.0),
            (3, "Desk", "Furniture", "2024-01-07", 300.0),
            (4, "Chair", "Furniture", "2024-01-08", 150.0),
            (5, "Laptop", "Electronics", "2024-02-02", 1100.0),
            (6, "Phone", "Electronics", "2024-02-03", 900.0),
            (7, "Desk", "Furniture", "2024-02-04", 350.0),
            (8, "Chair", "Furniture", "2024-02-05", 200.0),
        ],
        ["sale_id", "product", "category", "sale_date", "amount"],
    )
    return sales.withColumn("sale_date", F.to_date("sale_date"))


def product_rankings(sales, top_n=3):
    totals = sales.groupBy("product", "category").agg(F.sum("amount").alias("revenue"))
    w = Window.partitionBy("category").orderBy(F.col("revenue").desc(), F.col("product"))
    return (
        totals.withColumn("rank", F.dense_rank().over(w))
        .filter(F.col("rank") <= top_n)
        .orderBy("category", "rank")
    )


def monthly_growth(sales):
    monthly = sales.groupBy(
        "category", F.date_format("sale_date", "yyyy-MM").alias("month")
    ).agg(F.sum("amount").alias("revenue"))
    w = Window.partitionBy("category").orderBy("month")
    return (
        monthly.withColumn("prev_revenue", F.lag("revenue").over(w))
        .withColumn(
            "growth_pct",
            F.round((F.col("revenue") - F.col("prev_revenue")) / F.col("prev_revenue") * 100, 2),
        )
        .orderBy("category", "month")
    )


sales = build_sales(spark)
print("top products per category")
product_rankings(sales).show()
print("month over month")
monthly_growth(sales).show()
```

| Line | What it does |
| --- | --- |
| 1-2 | Imports `Window` and Spark functions. |
| 5-19 | `build_sales` creates eight sales rows across two categories and two months and parses the date. |
| 22-29 | `product_rankings` aggregates revenue per product, ranks inside each category with a product-name tie-breaker, filters to top N and sorts. |
| 32-44 | `monthly_growth` aggregates category/month revenue, adds the `lag` previous revenue and computes rounded growth percent. |
| 47-51 | Builds the data, runs both functions and shows their outputs. |

Expected output:

```output
top products per category
+-------+-----------+-------+----+
|product|   category|revenue|rank|
+-------+-----------+-------+----+
| Laptop|Electronics| 2300.0|   1|
|  Phone|Electronics| 1700.0|   2|
|   Desk|  Furniture|  650.0|   1|
|  Chair|  Furniture|  350.0|   2|
+-------+-----------+-------+----+
month over month
+-----------+-------+-------+------------+----------+
|   category|  month|revenue|prev_revenue|growth_pct|
+-----------+-------+-------+------------+----------+
|Electronics|2024-01| 2000.0|        NULL|      NULL|
|Electronics|2024-02| 2000.0|      2000.0|       0.0|
|  Furniture|2024-01|  450.0|        NULL|      NULL|
|  Furniture|2024-02|  550.0|       450.0|     22.22|
+-----------+-------+-------+------------+----------+
```

## Common mistakes

- Ranking without a tie-breaker, so results change between runs.
- Using `rank` instead of `dense_rank` for top N, where ties can push the cutoff.
- Partitioning by the wrong column, which ranks globally instead of per category.
- Dividing by a null previous value for the first month; guard it with `F.when`.

## Practice

```quiz
{
  "question": "For month-over-month growth you compare each month with the previous one. Which window function gives you the previous month's revenue?",
  "options": ["row_number()", "rank()", "lag()", "dense_rank()"],
  "answer": 2,
  "explanation": "lag('revenue', 1) over a window ordered by month returns the previous row's revenue on the current row."
}
```

```exercise
{
  "title": "Compute a running revenue total",
  "prompt": "Add a running_total column that sums revenue from the first month up to the current month, ordered by month.",
  "starter": "w = Window.orderBy('month')\nresult = monthly.withColumn('running_total', ...)",
  "solution": "w = Window.orderBy('month').rowsBetween(Window.unboundedPreceding, Window.currentRow)\nresult = monthly.withColumn('running_total', F.sum('revenue').over(w))",
  "explanation": "A window ordered by month with an unbounded-preceding to current-row frame accumulates every value seen so far."
}
```

Tests for the analytics functions (assuming they live in `analytics.py`):

```python
import pytest
from pyspark.sql import SparkSession

from analytics import build_sales, monthly_growth, product_rankings


@pytest.fixture(scope="session")
def spark():
    return (
        SparkSession.builder.master("local[2]")
        .appName("test-windows")
        .config("spark.ui.enabled", "false")
        .getOrCreate()
    )


def test_top_product_per_category(spark):
    top = product_rankings(build_sales(spark), top_n=1)
    rows = {(r["category"], r["product"]) for r in top.collect()}
    assert rows == {("Electronics", "Laptop"), ("Furniture", "Desk")}


def test_monthly_growth(spark):
    rows = {
        (r["category"], r["month"]): r
        for r in monthly_growth(build_sales(spark)).collect()
    }
    assert rows[("Electronics", "2024-02")]["growth_pct"] == 0.0
    assert rows[("Furniture", "2024-02")]["growth_pct"] == pytest.approx(22.22)
    assert rows[("Furniture", "2024-01")]["growth_pct"] is None
```

Run with `pytest -q`. Then add a `running_total(sales)` function using `rowsBetween` and test it.

## Summary

Windows turn "per group, in order" into a single expression. Aggregate to the right grain, partition by the group, order deterministically, and guard the first row; rank, top N and trend repeat those steps.

See also [Month-over-month growth](../../cookbook.html#f-014) — to measure month-over-month growth with windows.
