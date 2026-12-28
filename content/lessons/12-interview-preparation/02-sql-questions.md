---
title: SQL Interview Questions
summary: The SQL questions asked in data engineering interviews, with model answers and Spark SQL.
minutes: 25
level: Interview
tags: [interview, sql, spark-sql]
---

## What is it?

SQL interview questions test whether you turn a business question into a correct query. Themes: joins, `GROUP BY`/`HAVING`, `NULL` semantics, duplicates, windows, `UNION`, tables and views, parameterized SQL and Spark 4.3 SQL.

## Example

A product manager asks which customers placed at least two orders and how they rank by spend. You need a grouped aggregate, a filter, a ranking window and a safe left join.

## How it works

SQL evaluation order: `FROM`/`JOIN` → `WHERE` → `GROUP BY` → `HAVING` → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT`. `WHERE` filters rows before grouping and cannot use aggregates or `SELECT` aliases; `HAVING` filters groups and can use aggregates.

1. **`NULL` and `COUNT`.** `NULL` means unknown; comparisons return `UNKNOWN`, false in `WHERE`. Use `IS NULL` and `COALESCE`. `COUNT(*)` counts rows; `COUNT(col)` skips nulls. `NOT IN (..., NULL)` is never true; use `NOT EXISTS`.
2. **Joins and filters.** Inner keeps matches; left keeps all left rows with nulls on the right when missing. A right-table condition in `WHERE` turns a left join into an inner join; put it in `ON`. Customers with no orders: `LEFT JOIN ... WHERE o.customer_id IS NULL` or `NOT EXISTS`.
3. **Duplicates and ranking.** Duplicates: `GROUP BY order_id HAVING COUNT(*) > 1`. Latest per key: `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC)` = 1. For `10, 10, 8`: `ROW_NUMBER` → `1, 2, 3`, `RANK` → `1, 1, 3`, `DENSE_RANK` → `1, 1, 2`. `GROUP BY` collapses rows; a window keeps them. Second-highest salary: `DENSE_RANK = 2` or `MAX(salary)` below the maximum.
4. **`UNION`, tables, views.** `UNION` removes duplicates with a shuffle; `UNION ALL` is cheaper. `DROP TABLE` deletes a managed table's data and metadata; for an external table only metadata goes and files at `LOCATION` stay. `createOrReplaceTempView` overwrites, so reruns are idempotent.
5. **Spark SQL and 4.3.** `spark.sql()` and DataFrames share Catalyst and give the same plans. Bind values with `spark.sql("... :id", args={"id": value})`, never f-strings. `EXPLAIN` shows shuffles, `BroadcastHashJoin` and pushed filters. Spark 4.3 adds `JSON_TABLE`, `UNNEST` and `ASOF JOIN`.

## Code

```python
customers = spark.createDataFrame(
    [(1, "Ada"), (2, "Grace"), (3, "Alan")], ["customer_id", "name"]
)
orders = spark.createDataFrame(
    [
        (101, 1, 120.0, "2024-01-05"),
        (102, 1, 80.0, "2024-02-10"),
        (103, 2, 200.0, "2024-01-20"),
        (104, 2, 50.0, "2024-03-02"),
        (105, 3, 300.0, "2024-02-15"),
    ],
    ["order_id", "customer_id", "amount", "order_date"],
)
customers.createOrReplaceTempView("customers")
orders.createOrReplaceTempView("orders")

result = spark.sql("""
WITH customer_totals AS (
    SELECT customer_id,
           COUNT(*) AS order_count,
           SUM(amount) AS total_amount,
           MAX(order_date) AS last_order
    FROM orders
    GROUP BY customer_id
),
ranked AS (
    SELECT customer_id, order_count, total_amount, last_order,
           RANK() OVER (ORDER BY total_amount DESC) AS spend_rank
    FROM customer_totals
    WHERE order_count >= 2
)
SELECT r.customer_id, c.name, r.order_count, r.total_amount, r.spend_rank
FROM ranked r
LEFT JOIN customers c ON c.customer_id = r.customer_id
ORDER BY r.spend_rank
""")
result.show()
```

| Line | What it does |
| --- | --- |
| 1-3 | Builds the customers DataFrame. |
| 4-13 | Builds the orders DataFrame. |
| 14-15 | Registers both DataFrames as temp views for SQL. |
| 17-36 | Runs the query: `customer_totals` aggregates orders per customer, `ranked` ranks spend with `RANK()` and drops customers with fewer than two orders, then the left join adds the name and orders by rank. |
| 37 | Shows the result, which runs the job. |

Expected output:

```output
+-----------+-----+-----------+------------+----------+
|customer_id| name|order_count|total_amount|spend_rank|
+-----------+-----+-----------+------------+----------+
|          2|Grace|          2|       250.0|         1|
|          1|  Ada|          2|       200.0|         2|
+-----------+-----+-----------+------------+----------+
```

## Common mistakes

- **Filtering a left join in `WHERE`.** `WHERE c.id IS NOT NULL` behaves like an inner join; put the condition in `ON`.
- **`NOT IN` with a nullable subquery.** Never matches; use `NOT EXISTS`.
- **`COUNT(*)` vs `COUNT(col)`.** `COUNT(*)` counts rows; `COUNT(col)` skips nulls. `NULL = NULL` is not true; use `IS NULL`.
- **Building SQL with f-strings.** Injection risk; use named parameters. Prefer `UNION ALL` unless deduplication is required.

## Practice

```quiz
{
  "question": "A left join is followed by WHERE right_table.id = 5. What is the effective result?",
  "options": ["All left rows, with nulls where unmatched", "An inner join filtered to id = 5", "All rows from both tables", "A syntax error"],
  "answer": 1,
  "explanation": "WHERE removes rows where the right side is null, so unmatched left rows disappear. The query behaves like an inner join. Put the condition in the ON clause to keep unmatched rows."
}
```

```exercise
{
  "title": "Find customers without orders",
  "prompt": "Return customer_id and name for customers who have no rows in orders. Use NOT EXISTS.",
  "starter": "customers.createOrReplaceTempView(\"customers\")\norders.createOrReplaceTempView(\"orders\")\n# write your query\n",
  "solution": "result = spark.sql(\"\"\"\nSELECT c.customer_id, c.name\nFROM customers c\nWHERE NOT EXISTS (\n    SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id\n)\n\"\"\")\nresult.show()",
  "explanation": "NOT EXISTS is null-safe: it checks whether the subquery returns any row, so a NULL customer_id in orders cannot silently break the result."
}
```

## Summary

SQL interviews test semantics: evaluation order, join filters, nulls and duplicates. Write the query in steps and check `EXPLAIN`.

See also [Spark SQL and Temporary Views](../08-reading-and-writing-data/spark-sql-and-temp-views.html) — for querying DataFrames with SQL and temp views.
