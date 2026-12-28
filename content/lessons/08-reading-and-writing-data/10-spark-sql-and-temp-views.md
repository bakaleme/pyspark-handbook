---
title: Spark SQL and Temporary Views
summary: Query DataFrames with Spark SQL by registering temp views and using safe parameterized queries in PySpark 4.3.
minutes: 15
level: Intermediate
tags: [spark-sql, temp-views, pyspark]
---

## What is it?

**Spark SQL** is the SQL dialect inside Spark. A **temporary view** gives a DataFrame a table name inside one session. `spark.sql(...)` returns a DataFrame, so you can mix SQL and Python in one pipeline.

## Example

A notebook loads orders as a DataFrame. The next cell is a SQL query written by an analyst: `SELECT customer_id, SUM(amount) AS total FROM orders GROUP BY customer_id`. The cell returns a DataFrame and your Python code keeps working with it.

## How it works

- `createOrReplaceTempView("orders")` replaces any old view and is safe to rerun in notebooks.
- `createTempView("orders")` fails if the name exists, with an `AnalysisException` containing `TEMP_TABLE_OR_VIEW_ALREADY_EXISTS`.
- `createOrReplaceGlobalTempView("orders")` stores the view under `global_temp`; other sessions in the same application read `global_temp.orders`. Temp views live only in their session; global temp views live for the application.
- SQL and the DataFrame API compile to the same Catalyst plan, so SQL is not slower. Pick the one that reads better.
- Parameterized queries bind values as literals: `spark.sql("... WHERE amount >= :min_amount", args={"min_amount": 100})`. Never build SQL with f-strings from user input, because a value like `100 OR 1=1` can change the query.
- Spark 4.3 SQL adds `JSON_TABLE`, ANSI `UNNEST` in `FROM`, and opt-in `ASOF JOIN` after `SET spark.sql.join.asofJoin.enabled=true`.

## Code

Input: three orders, two of them at or above 100.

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

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions with the short `F` alias. |
| 3-6 | Builds the `orders` DataFrame with three rows. |
| 7 | Registers the DataFrame as the temp view `orders`. |
| 8 | Registers it again; the replace version allows this rerun. |
| 10-14 | Runs a parameterized SQL query and returns a DataFrame. |
| 15 | Shows the SQL result table. |
| 17 | Builds the same answer with the DataFrame API and shows it. |
| 19 | Registers the DataFrame as a global temp view. |
| 20 | Counts rows through `global_temp` and prints the number. |

Expected output:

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
- **Building SQL with f-strings.** User values can escape the string and change the query. Use `args={...}` parameters.
- **Expecting temp views to survive a restart.** They live in one session only.
- **Forgetting the `global_temp.` prefix** when reading a global temp view.

## Practice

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

Register a DataFrame as a temp view and SQL can query it by name. `spark.sql` returns a DataFrame, so Python and SQL share one Catalyst plan. Prefer `createOrReplaceTempView` for rerunnable notebooks and `args={...}` parameters for safe values.

See also [Query a temp view with parameterized spark.sql](../../cookbook.html#n-011) and [Create managed and external tables and compare them](../../cookbook.html#n-012).
