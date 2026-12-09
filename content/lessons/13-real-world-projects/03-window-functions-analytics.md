---
title: "Project 3: Window Functions Analytics"
summary: Rank products, keep top N per category, and compute month-over-month growth.
minutes: 35
level: Project
tags: [project, window-functions, analytics]
---

## What is it?

An analytics project built entirely with window functions:

- rank products inside each category by revenue
- keep the top N per category
- compute month-over-month growth per category

**Requirements**

- Load sales with `sale_id`, `product`, `category`, `sale_date`, `amount`.
- Aggregate revenue per product and category.
- Rank with `dense_rank`, breaking ties deterministically by product name.
- Return at most `top_n` products per category (default 3).
- Compute monthly revenue per category and the growth percentage vs the previous month.
- Sort every output so results are reproducible.

## Why do we need it?

This is the shape of most analytics work: "best per group", "trend over time", "top N".
Window functions solve all three without collapsing rows or writing self-joins. The project
also shows the two classic traps: a non-deterministic order and a `lag` that returns null for
the first month.

## A simple real-world example

A category manager asks: "Which products lead each category, and is the category growing?"
The first question is a rank per partition; the second is a `lag` over monthly totals. One
sales table answers both, and the output can feed a dashboard directly.

## How it works

1. Build and type the sales data.
2. Aggregate to product level.
3. Rank inside `category`.
4. Filter to top N.
5. Aggregate to category/month.
6. Compare each month with the previous one using `lag`.

```diagram
{"name": "partitions", "caption": "The window splits sales by category; ranking and running calculations restart in each partition.", "alt": "Sales rows split into category partitions, each processed with its own window"}
```

The window matters more than the function. `partitionBy("category")` restarts the rank per
category; `orderBy("month")` gives `lag` a meaningful previous row.

## PySpark syntax

```python
w = Window.partitionBy("category").orderBy(F.col("revenue").desc())
df.withColumn("rank", F.dense_rank().over(w))
df.withColumn("prev", F.lag("revenue").over(Window.partitionBy("category").orderBy("month")))
df.withColumn("running", F.sum("amount").over(w.rowsBetween(Window.unboundedPreceding, Window.currentRow)))
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–2 | Imports windows and functions. |
| 5 | Defines a helper that creates the sample data. |
| 6–18 | Builds eight sales rows across two categories and two months. |
| 19 | Converts the date string to a real date. |
| 22 | Ranking function with a configurable top N. |
| 23 | Aggregates revenue to one row per product. |
| 24 | Window: per category, highest revenue first, product name as tie-breaker. |
| 26 | Adds the dense rank. |
| 27 | Keeps only the top N. |
| 28 | Sorts the output. |
| 32 | Growth function. |
| 33–35 | Groups by category and month. |
| 36 | Window ordered by month inside each category. |
| 38 | Pulls the previous month's revenue. |
| 41 | Computes the percentage change and rounds it. |
| 43 | Sorts the trend table. |
| 47–51 | Runs both functions and prints their outputs. |

## Sample input

```text
+-------+-------+-----------+----------+------+
|sale_id|product|   category| sale_date|amount|
+-------+-------+-----------+----------+------+
|      1| Laptop|Electronics|2024-01-05|1200.0|
|      2|  Phone|Electronics|2024-01-06| 800.0|
|      3|   Desk|  Furniture|2024-01-07| 300.0|
|      4|  Chair|  Furniture|2024-01-08| 150.0|
|      5| Laptop|Electronics|2024-02-02|1100.0|
|      6|  Phone|Electronics|2024-02-03| 900.0|
|      7|   Desk|  Furniture|2024-02-04| 350.0|
|      8|  Chair|  Furniture|2024-02-05| 200.0|
+-------+-------+-----------+----------+------+
```

## Expected output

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

- **Ranking without a tie-breaker.** Results change between runs.
- **Using `rank` instead of `dense_rank` for "top N products".** Ties can push the cutoff.
- **Partitioning by the wrong column.** Ranking globally instead of per category.
- **Dividing by a null previous value.** The first month has no previous month; handle it with
  `F.when(F.col("prev_revenue").isNotNull(), ...)`.
- **Forgetting that `lag` is per partition.** Without `partitionBy`, the first row of a new
  category inherits the last row of the previous one.
- **Rounding too early.** Round only for display.

## Performance tips

- Aggregate before windowing: the window then runs on far fewer rows.
- Reuse a `WindowSpec` when several columns share it.
- Filter before the window when the filter does not depend on it.
- Keep the partition key reasonably sized; one giant partition is one task.
- For top N on huge data, consider `distinct`/aggregate first, then window.

## Interview questions

**1. Why aggregate before ranking?**

The rank is per product, so the product grain is enough. Ranking the raw sale rows would rank individual sales, not products, and the window would process many more rows.

**2. What does `lag` return for the first month?**

Null, because there is no previous row in the partition. The growth is null too, which is usually correct; a dashboard can display "n/a".

**3. `dense_rank` vs `rank` here?**

`dense_rank` gives consecutive positions (1, 2, 3) even with ties. With `rank`, a tie at 1 would make the next product 3, and "top 3" could return only two products. Both are defensible; the choice must be stated.

**4. How would you compute a 3-month moving average?**

Add a frame: `F.avg("revenue").over(w.rowsBetween(-2, 0))`. `rowsBetween` counts rows; `rangeBetween` counts value ranges.

**5. How do you handle categories with one month only?**

`lag` returns null, so guard the division, or `fillna` for the previous value when 0 is acceptable. Never divide by null without a `when`.

**6. Why is the output sorted in the function?**

Tests and demos should be deterministic. `orderBy` before returning makes comparisons stable.

## Practice exercises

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

Windows turn "per group, in order" into a single expression. The recipe: aggregate to the right grain, partition by the group, order deterministically, and guard the first row. Rank, top N and trend are the same three steps repeated.

See also [Month-over-month growth](../../cookbook.html#f-014) — to measure month-over-month growth with windows.
