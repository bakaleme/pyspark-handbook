---
title: Spark SQL and Temporary Views
summary: Query DataFrames with Spark SQL by registering temp views and using safe parameterized queries in PySpark 4.3.
minutes: 15
level: Intermediate
tags: [spark-sql, temp-views, pyspark]
---

## What is it?

**Spark SQL** is the SQL dialect inside Spark. A **temporary view** gives a DataFrame a table name inside one session.

Register a view, then query it with SQL:

```python
orders.createOrReplaceTempView("orders")
spark.sql("SELECT * FROM orders")
```

`spark.sql(...)` returns a DataFrame. You can mix SQL and Python in one pipeline.

## Why do we need it?

SQL is still the fastest way to write many queries. Analysts write SQL. Pipelines often hold DataFrames.

Temp views connect the two. You register a DataFrame once. Then SQL and Python both read it.

Both APIs compile to the same Catalyst logical plan and the same physical plan. SQL is not slower than the DataFrame API. Pick the tool that reads better.

## A simple real-world example

A notebook loads orders as a DataFrame. The next cell is written by an analyst in SQL:

```sql
SELECT customer_id, SUM(amount) AS total
FROM orders
GROUP BY customer_id
```

The cell returns a DataFrame. Your Python code keeps working with it.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">DataFrame in Python</span><span class="flow-arrow">→</span><span class="flow-box">createOrReplaceTempView</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Named view orders</span></div>
  <div class="flow-row"><span class="flow-box">spark.sql query</span><span class="flow-arrow">→</span><span class="flow-box">Catalyst plan</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">DataFrame back</span></div>
  <figcaption>A temp view names a DataFrame. SQL reads the name and returns a DataFrame.</figcaption>
</figure>

Three view calls exist:

- `createOrReplaceTempView("orders")` replaces any old view. Use this in notebooks. Cells often rerun.
- `createTempView("orders")` fails if the name exists. In PySpark 4.3 the rerun error is an `AnalysisException` with `TEMP_TABLE_OR_VIEW_ALREADY_EXISTS` (the Scala name is `TempTableAlreadyExistsException`).
- `createOrReplaceGlobalTempView("orders")` stores the view in `global_temp`. Other sessions in the same application can read `global_temp.orders`.

A temp view lives only in its session. Restart Spark and the view is gone. A global temp view lives for the application.

## PySpark syntax

Register and query:

```python
df.createOrReplaceTempView("orders")
result = spark.sql("SELECT * FROM orders WHERE amount >= 100")
result.show()
```

Safe parameterized query. Spark binds the value as a literal. Never build SQL with f-strings from user input:

```python
spark.sql(
    "SELECT * FROM orders WHERE amount >= :min_amount",
    args={"min_amount": 100},
)
```

F-strings are unsafe here. A value such as `100 OR 1=1` can change your query. Parameters cannot.

On Databricks, a `%sql` cell runs SQL and stores its result DataFrame as `_sqldf` for the next Python cell.

Spark 4.3 SQL additions worth knowing:

```sql
-- JSON_TABLE turns a JSON array into typed rows
SELECT * FROM JSON_TABLE(
  '{"orders": [{"id": 1}, {"id": 2}]}',
  '$.orders[*]' COLUMNS (id INT PATH '$.id')
);
```

```sql
-- ANSI UNNEST expands an array column in FROM
SELECT id, elem FROM (
  VALUES (1, ARRAY(10, 20)), (2, ARRAY(30))
) AS data(id, arr), LATERAL UNNEST(arr) AS t(elem);
```

```sql
SET spark.sql.join.asofJoin.enabled = true;
-- ASOF JOIN finds the latest quote at or before each trade
SELECT t.trade_time, q.bid_price
FROM trades t
LEFT ASOF JOIN quotes q
  MATCH_CONDITION (t.trade_time >= q.quote_time)
  ON t.symbol = q.symbol;
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [(1, 101, 150.0, "paid"), (2, 102, 50.0, "pending"), (3, 101, 200.0, "paid")],
    ["order_id", "customer_id", "amount", "status"],
)
orders.createOrReplaceTempView("orders")
orders.createOrReplaceTempView("orders")  # safe to rerun a notebook cell

result = spark.sql(
    "SELECT order_id, customer_id, amount FROM orders "
    "WHERE amount >= :min_amount ORDER BY order_id",
    args={"min_amount": 100},
)
result.show()

orders.filter(F.col("amount") >= 100).select("order_id", "customer_id", "amount").orderBy("order_id").show()

orders.createOrReplaceGlobalTempView("orders_global")
print("global_temp rows:", spark.sql("SELECT COUNT(*) AS n FROM global_temp.orders_global").collect()[0].n)
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions with the short `F` alias. |
| 3 | Starts building the `orders` DataFrame. |
| 4 | Defines three order rows as Python tuples. |
| 5 | Names the four columns of the DataFrame. |
| 6 | Ends the DataFrame creation call. |
| 7 | Registers the DataFrame as the temp view `orders`. |
| 8 | Registers it again. The replace version allows this rerun. |
| 10 | Starts a parameterized SQL query. |
| 11 | Selects three columns from the `orders` view. |
| 12 | Filters by the named parameter `:min_amount`. |
| 13 | Binds `min_amount` to the Python value 100. |
| 14 | Ends the `spark.sql` call and returns a DataFrame. |
| 15 | Prints the SQL result table. |
| 17 | Builds the same answer with the DataFrame API and prints it. |
| 19 | Registers the DataFrame as a global temp view. |
| 20 | Counts rows through `global_temp` and prints the number. |

## Sample input

```text
order_id | customer_id | amount | status
1        | 101         | 150.0  | paid
2        | 102         | 50.0   | pending
3        | 101         | 200.0  | paid
```

## Expected output

```output
+--------+-----------+------+
|order_id|customer_id|amount|
+--------+-----------+------+
|       1|        101| 150.0|
|       3|        101| 200.0|
+--------+-----------+------+

+--------+-----------+------+
|order_id|customer_id|amount|
+--------+-----------+------+
|       1|        101| 150.0|
|       3|        101| 200.0|
+--------+-----------+------+

global_temp rows: 3
```

## Common mistakes

- **Using `createTempView` in notebooks.** A rerun fails because the view already exists. Use `createOrReplaceTempView`.
- **Building SQL with f-strings.** User values can break out of the string and change the query. Use `args={...}` parameters.
- **Expecting temp views to survive a restart.** They live in one session only.
- **Confusing temp and global views.** Plain views hide the catalog. Global views need the `global_temp.` prefix.
- **Editing a SQL string to reuse a DataFrame.** Register a view once, then query any name.
- **Forgetting ASOF JOIN is opt-in.** Set `spark.sql.join.asofJoin.enabled=true` first.

## Performance tips

- SQL and the DataFrame API build the same Catalyst plan. Choose for readability, not speed.
- Temp views cost nothing extra. They are a name over the same logical plan.
- Keep parameters typed numbers or strings in `args`. Spark binds them as literals.
- Use `EXPLAIN` on the SQL form when you doubt a plan. The plan matches the DataFrame form.

## Interview questions

1. Why do Spark SQL and the DataFrame API have the same performance?
2. What is the difference between `createTempView` and `createOrReplaceTempView`?
3. How do you make a view readable from other sessions?
4. How do parameterized queries prevent SQL injection?
5. What does `spark.sql(...)` return, and why does that matter?

## Practice exercises

```quiz
{
  "question": "A notebook cell registers a view, then you rerun the cell. Which call is safe?",
  "options": ["df.createTempView(\"orders\")", "df.createOrReplaceTempView(\"orders\")", "spark.stop()", "df.show()"],
  "answer": 1,
  "explanation": "createOrReplaceTempView replaces the existing view, so rerunning the cell works. createTempView fails when the name already exists."
}
```

```exercise
{
  "title": "Safe threshold query",
  "prompt": "Register orders as a temp view, then return order_id and amount for rows with amount >= 100 using a named parameter :min_amount bound through args.",
  "starter": "orders.createOrReplaceTempView(\"orders\")\nresult = spark.sql(\"SELECT order_id, amount FROM orders WHERE amount >= :min_amount\", args={...})\nresult.show()",
  "solution": "orders.createOrReplaceTempView(\"orders\")\nresult = spark.sql(\"SELECT order_id, amount FROM orders WHERE amount >= :min_amount ORDER BY order_id\", args={\"min_amount\": 100})\nresult.show()",
  "explanation": "The view gives SQL a table name. The args dict binds min_amount as a literal, so input cannot change the query text."
}
```

## Summary

Register a DataFrame as a temp view and SQL can query it by name. `spark.sql` returns a DataFrame, so Python and SQL interop freely and share one Catalyst plan. Prefer `createOrReplaceTempView` for rerunnable notebooks and `args={...}` parameters for safe values. This builds on [CSV, JSON, Parquet and ORC](csv-json-parquet-orc.html) for files and [Managed vs external tables](managed-vs-external-tables.html) for registered tables; runnable versions are Cookbook [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011) and [Create managed and external tables and compare them](../../cookbook.html#n-012).
