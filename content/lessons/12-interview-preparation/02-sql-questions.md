---
title: SQL Interview Questions
summary: The SQL questions asked in data engineering interviews, with model answers and Spark SQL.
minutes: 25
level: Interview
tags: [interview, sql, spark-sql]
---

## What is it?

SQL interview questions test whether you can turn a business question into a correct query.
The recurring themes are:

- join types and where filters belong
- `GROUP BY` and `HAVING`
- `NULL` semantics
- duplicates and deduplication
- window functions
- date and cohort logic
- `UNION` vs `UNION ALL`
- managed vs external tables, temp views, parameterized SQL
- Spark 4.3 SQL: `JSON_TABLE`, ANSI `UNNEST`, `ASOF JOIN`

## Why do we need it?

SQL is the shared language between data engineers, analysts and product teams. In PySpark,
`spark.sql()` is a first-class API, and many Spark optimizations are easier to trigger with a
clear SQL query. Interviewers also use SQL to test careful thinking: most wrong answers are
wrong because of a misplaced filter or a hidden `NULL`, not because of syntax.

## A simple real-world example

A product manager asks: "Which customers placed at least two orders, and how do they rank by
spend?" You need a join, a grouped aggregate, a `HAVING`-style filter and a ranking window in
one query. A single careless filter can turn a left join into an inner join and silently
drop customers.

## How it works

SQL is written in one order but evaluated in another. Knowing the logical order explains
most tricky questions:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">FROM / JOIN</span><span class="flow-arrow">→</span><span class="flow-box">WHERE</span><span class="flow-arrow">→</span><span class="flow-box">GROUP BY</span><span class="flow-arrow">→</span><span class="flow-box">HAVING</span></div>
  <div class="flow-row"><span class="flow-box">SELECT</span><span class="flow-arrow">→</span><span class="flow-box">DISTINCT</span><span class="flow-arrow">→</span><span class="flow-box">ORDER BY</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">LIMIT</span></div>
  <figcaption>Filtering happens before grouping; aliases from SELECT are not visible in WHERE.</figcaption>
</figure>

Two consequences follow:

1. `WHERE` cannot use an aggregate or a `SELECT` alias.
2. `HAVING` runs after grouping, so it can filter on `COUNT(*)` or `SUM(amount)`.

## PySpark syntax

```python
from pyspark.sql import functions as F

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

# The DataFrame API expresses the same logic
orders.groupBy("customer_id").agg(F.sum("amount").alias("total")).show()

# Injection-safe parameterized SQL: Spark binds the values, never interpolate
big_orders = spark.sql(
    "SELECT * FROM orders WHERE amount > :min_amount",
    args={"min_amount": 100.0},
)
big_orders.show()
```

## Commonly used code

```sql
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
ORDER BY r.spend_rank;
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1–8 | First CTE `customer_totals`: aggregates orders per customer. |
| 2–5 | Keeps the customer, order count, total spend and most recent order date. |
| 6–7 | Reads `orders` and groups rows by `customer_id`. |
| 9–14 | Second CTE `ranked`: ranks customers by total spend. |
| 11 | `RANK()` gives ties the same rank and then skips numbers. |
| 13 | Drops customers with fewer than two orders after aggregation. |
| 15 | Final projection: customer id, name, count, total and rank. |
| 16 | Starts from the ranked customers. |
| 17 | Left join adds the name; unmatched customers would still appear with a null name. |
| 18 | Orders the final result by rank. |

## Sample input

```text
customers                      orders
+-----------+-----+            +--------+-----------+------+----------+
|customer_id| name|            |order_id|customer_id|amount|order_date|
+-----------+-----+            +--------+-----------+------+----------+
|          1|  Ada|            |     101|          1| 120.0|2024-01-05|
|          2|Grace|            |     102|          1|  80.0|2024-02-10|
|          3| Alan|            |     103|          2| 200.0|2024-01-20|
+-----------+-----+            |     104|          2|  50.0|2024-03-02|
                               |     105|          3| 300.0|2024-02-15|
                               +--------+-----------+------+----------+
```

## Expected output

```output
+-----------+-----+-----------+------------+----------+
|customer_id| name|order_count|total_amount|spend_rank|
+-----------+-----+-----------+------------+----------+
|          2|Grace|          2|       250.0|         1|
|          1|  Ada|          2|       200.0|         2|
+-----------+-----+-----------+------------+----------+
```

Customer 3 is excluded: one order is not enough. `RANK()` gives Grace rank 1 and Ada rank 2.

## Common mistakes

- **Filtering a left join in `WHERE`.** `LEFT JOIN ... WHERE c.id IS NOT NULL` behaves like
  an inner join. Put the condition in the `ON` clause when unmatched rows must survive.
- **`NOT IN` with `NULL`.** `x NOT IN (1, 2, NULL)` is never true, because comparing with
  `NULL` yields `UNKNOWN`. Use `NOT EXISTS` or filter nulls.
- **`COUNT(*)` vs `COUNT(col)`.** `COUNT(*)` counts rows; `COUNT(col)` skips nulls.
- **Selecting a non-aggregated column.** Every selected column must be grouped or aggregated.
- **Assuming `NULL = NULL` is true.** It is `UNKNOWN`; use `IS NULL`.
- **`UNION` when `UNION ALL` is intended.** `UNION` removes duplicates and costs a shuffle.
- **Using `HAVING` without a group.** Prefer `WHERE` for row-level filters.
- **String dates.** Compare real dates, not strings in mixed formats.
- **Building SQL with f-strings.** `"... WHERE id = " + user_input` is SQL injection.
  Use `spark.sql("... :id", args={"id": value})` so Spark binds the value safely.
- **Expecting `DROP TABLE` to delete external data.** For external tables it drops
  only the metadata; the files at the `LOCATION` remain.

## Performance tips

- Filter and select early; push work down to the scan.
- Avoid functions on join keys: `WHERE date(order_time) = '2024-01-01'` blocks pruning.
- Use `EXISTS`/`NOT EXISTS` instead of `IN` with large subqueries.
- Avoid `SELECT *`; column pruning matters on wide tables.
- Prefer `UNION ALL` unless deduplication is required.
- Use window functions instead of self-joins for ranking and running totals.
- In Spark SQL, `/*+ BROADCAST(customers) */` hints a small-table join.
- Check `EXPLAIN` to confirm partition pruning and join strategy.
- Prefer `createOrReplaceTempView`: rerunning a notebook cell never fails on a
  duplicate view name.
- Spark SQL and the DataFrame API share Catalyst — choose for readability, not speed.

## Interview questions

**1. What is the difference between `WHERE` and `HAVING`?**

`WHERE` filters rows before grouping and cannot use aggregates. `HAVING` filters groups
after `GROUP BY` and can use `COUNT`, `SUM` and other aggregates.

**2. What is the difference between `COUNT(*)` and `COUNT(column)`?**

`COUNT(*)` counts rows. `COUNT(column)` counts only rows where that column is not null. On a
table with nulls, the two numbers differ.

**3. Why is `NULL` special?**

`NULL` means "unknown". Any comparison with it returns `UNKNOWN`, which is treated as false
in a `WHERE`. Use `IS NULL` or `IS NOT NULL`, and `COALESCE` to supply a default.

**4. Inner join vs left join?**

An inner join keeps only matching rows from both sides. A left join keeps every row from the
left side and fills the right side with nulls when there is no match.

**5. How do you find duplicate rows?**

```sql
SELECT order_id, COUNT(*) AS n
FROM orders
GROUP BY order_id
HAVING COUNT(*) > 1;
```

**6. How do you keep only the latest row per key?**

```sql
SELECT *
FROM (
    SELECT o.*,
           ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date DESC) AS rn
    FROM orders o
) t
WHERE rn = 1;
```

**7. `ROW_NUMBER`, `RANK` or `DENSE_RANK`?**

For values `10, 10, 8`: `ROW_NUMBER` gives `1, 2, 3`, `RANK` gives `1, 1, 3`, and
`DENSE_RANK` gives `1, 1, 2`. Use `ROW_NUMBER` for deduplication, and `RANK`/`DENSE_RANK`
when ties must share a position.

**8. `UNION` vs `UNION ALL`?**

`UNION` removes duplicates, which requires a shuffle. `UNION ALL` keeps everything and is
much cheaper. Deduplicate later only if you need to.

**9. How do you find customers with no orders?**

```sql
SELECT c.*
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.customer_id
WHERE o.customer_id IS NULL;
```

Or, often faster and null-safe:

```sql
SELECT * FROM customers c
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id);
```

**10. What is the difference between a window function and `GROUP BY`?**

`GROUP BY` collapses rows into one row per group. A window function computes across related
rows while keeping every row, which is why it can rank or accumulate.

**11. How do you find the second-highest salary?**

```sql
SELECT MAX(salary) FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);
```

Or, with a window: `DENSE_RANK() OVER (ORDER BY salary DESC)` and filter `rank = 2`.

**12. Managed vs external tables — what happens on `DROP TABLE`?**

A managed table's data is owned by the catalog (in Unity Catalog, by the catalog
schema). `DROP TABLE` removes the metadata **and the data**. An external table
registers data that lives at a `LOCATION` you control: `DROP TABLE` removes only the
metadata, and the files stay on disk. Rule: managed for pipelines you own end-to-end;
external when the files are shared, landed by another system, or must survive a drop.

**13. `createTempView` vs `createOrReplaceTempView` vs `createOrReplaceGlobalTempView`?**

All three register a DataFrame as a SQL view without writing data. Temp views are
**session-scoped**: they disappear when the session ends. `createOrReplaceTempView`
overwrites an existing view of the same name, so notebook reruns are idempotent —
prefer it. `createOrReplaceGlobalTempView` publishes the view cluster-wide (in
`spark.globalTempDatabase`), so other sessions and applications can query it; it
lasts until the application ends or the view is dropped. Use the smallest scope that
works: session first.

**14. Is Spark SQL faster or slower than the DataFrame API?**

Neither — they are the same engine. `spark.sql(...)` and DataFrame operations both
build a logical plan that Catalyst optimizes identically (pushdown, pruning, join
reordering, AQE). Performance differences come from the plan you express, not the
surface syntax. Pick whichever reads clearer; hints such as `/*+ BROADCAST(t) */`
work in both.

**15. How do you write injection-safe parameterized queries in PySpark?**

Never interpolate user input with f-strings or concatenation — that is SQL injection
and a planning bug waiting to happen. Pass named parameters and let Spark bind them
as literals:

```python
result = spark.sql(
    "SELECT * FROM orders WHERE customer_id = :cid AND status = :status",
    args={"cid": customer_id, "status": "shipped"},
)
```

**16. Spark 4.3 SQL interview favourites: `JSON_TABLE`, `UNNEST`, `ASOF JOIN`?**

- `JSON_TABLE` flattens JSON into relational rows in SQL. It turns
  `'[{"a": 1}]'` into a table with column `a`:
  `SELECT * FROM JSON_TABLE('[{"a": 1}]', '$[*]' COLUMNS (a INT PATH '$.a'))`.
- ANSI `UNNEST` expands an array into rows as a table function:
  `SELECT * FROM UNNEST(ARRAY(1, 2)) AS t(x)`.
- `ASOF JOIN` is a point-in-time join: each left row matches the latest right row
  whose timestamp is at or before it (enable with
  `spark.sql.join.asofJoin.enabled=true`). In Spark the left side is exposed under
  the `ASOF` alias:

```sql
SELECT ASOF.id, ASOF.amt, quotes.v
FROM trades ASOF JOIN quotes
  ON ASOF.id = quotes.id AND ASOF.t >= quotes.t;
```

This replaces the classic self-join-plus-`MAX(timestamp)` pattern for "price as of
trade time" questions.

**17. What does `EXPLAIN` tell you in Spark?**

The parsed, analyzed and optimized plans plus the physical plan. Look for `Exchange`
(a shuffle), `BroadcastHashJoin` (small table), and pushed-down filters and columns.

## Practice exercises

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

SQL interviews are mostly about semantics: evaluation order, join filters, nulls and
duplicates. Write the query in steps (filter, group, rank, join), then check each step. Spark
SQL runs the same logic at scale, so a correct query and a good `EXPLAIN` plan are one skill.

See also [Spark SQL and Temporary Views](../08-reading-and-writing-data/spark-sql-and-temp-views.html) — for querying DataFrames with SQL and temp views.
