---
title: Cross and Self Joins
summary: Combine every row with every row, or join a table to itself with aliases.
minutes: 12
level: Intermediate
tags: [pyspark, joins, cross, self-join]
---

## What is it?

A **cross join** pairs every left row with every right row, so `m` rows times `n` rows gives `m × n` rows. A **self join** joins a DataFrame with itself and needs aliases to tell the sides apart. Spark 4.3 SQL also has the opt-in **ASOF join**, which matches each left row to at most one right row: the closest one satisfying one inequality.

## Example

A retail report needs every department × every month, including months with zero sales. A cross join builds the grid, then a left join attaches sales. In HR, a self join with `a.id < b.id` pairs employees in the same department once.

## How it works

- A cross join has no key, so Spark cannot shuffle by key. It may broadcast one side or use a nested-loop join.
- A self join is an ordinary join with aliases, which become qualifiers such as `a.department` and `b.department`. Without a condition, it is a cross join of the table with itself.
- Spark 4.3 `ASOF JOIN ... MATCH_CONDITION (t.ts >= q.ts) ON t.symbol = q.symbol` returns the most recent prior quote per trade. The inequality goes in `MATCH_CONDITION`; equality goes in `ON`. `LEFT ASOF JOIN` keeps unmatched left rows; plain `ASOF JOIN` drops them. Enable it with `spark.sql.join.asofJoin.enabled=true`.

## Code

```python
from pyspark.sql import functions as F

employees = spark.createDataFrame(
    [(1, "Ada", "Engineering", 120000), (2, "Bola", "Engineering", 90000), (3, "Chen", "Sales", 105000)],
    ["id", "name", "department", "salary"],
)
pairs = employees.alias("a").join(
    employees.alias("b"),
    (F.col("a.department") == F.col("b.department")) & (F.col("a.id") < F.col("b.id")),
)
pairs.select(
    F.col("a.name").alias("name_a"),
    F.col("b.name").alias("name_b"),
    F.col("a.department").alias("department"),
).show()

spark.conf.set("spark.sql.join.asofJoin.enabled", "true")
trades = spark.createDataFrame(
    [(1, "AAPL", "2024-01-15 10:05:00"), (2, "AAPL", "2024-01-15 09:15:00"), (3, "MSFT", "2024-01-15 10:05:00")],
    ["trade_id", "symbol", "ts"],
).withColumn("ts", F.to_timestamp("ts"))
quotes = spark.createDataFrame(
    [("AAPL", "2024-01-15 09:00:00", 100.0), ("AAPL", "2024-01-15 10:00:00", 105.0)],
    ["symbol", "ts", "price"],
).withColumn("ts", F.to_timestamp("ts"))
trades.createOrReplaceTempView("trades")
quotes.createOrReplaceTempView("quotes")
spark.sql("""
    SELECT t.trade_id, t.symbol, q.ts AS quote_ts, q.price
    FROM trades t
    ASOF JOIN quotes q
      MATCH_CONDITION (t.ts >= q.ts)
      ON t.symbol = q.symbol
    ORDER BY t.trade_id
""").show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates three employees in two departments. |
| 7 | Joins the table to itself, aliased as `a` and `b`. |
| 8 | Starts the join condition. |
| 9 | Same department and `a.id < b.id`, so each pair appears once and never pairs a row with itself. |
| 10 | Closes the join. |
| 11 | Starts the projection. |
| 12 | Names the `a` side. |
| 13 | Names the `b` side. |
| 14 | Takes the department from the `a` side. |
| 15 | Closes the projection and shows the result. |
| 17 | Enables Spark 4.3 ASOF joins for this session (opt-in). |
| 18-21 | Creates three trades and casts `ts` to timestamps. |
| 22-25 | Creates two AAPL quotes, also as timestamps. |
| 26-27 | Registers both as temp views for SQL. |
| 28-35 | ASOF-joins each trade to the most recent prior quote for its symbol; the MSFT trade has no quote and is dropped. |

Expected output:

```output
+------+------+-----------+
|name_a|name_b| department|
+------+------+-----------+
|   Ada|  Bola|Engineering|
+------+------+-----------+

+--------+------+-------------------+-----+
|trade_id|symbol|           quote_ts|price|
+--------+------+-------------------+-----+
|       1|  AAPL|2024-01-15 10:00:00|105.0|
|       2|  AAPL|2024-01-15 09:00:00|100.0|
+--------+------+-------------------+-----+
```

## Common mistakes

- **A self join without aliases.** Spark cannot tell which `id` you mean.
- **Forgetting `a.id < b.id`.** You get both `(Ada, Bola)` and `(Bola, Ada)`, plus `(Ada, Ada)`.
- **An accidental cross join.** A missing condition pairs everything, growing rows as `m × n`.
- **Putting equality in `MATCH_CONDITION` or forgetting the opt-in.** It accepts one inequality only, and stays off until `spark.sql.join.asofJoin.enabled=true` is set.

## Practice

```quiz
{
  "question": "A cross join of a 3-row DataFrame with a 4-row DataFrame returns how many rows?",
  "options": ["3", "4", "7", "12"],
  "answer": 3,
  "explanation": "Every left row pairs with every right row: 3 × 4 = 12."
}
```

```exercise
{
  "title": "Complete a store-date grid",
  "prompt": "Cross join a stores DataFrame (store_id, name) with a dates DataFrame (date), and count the resulting rows.",
  "starter": "from pyspark.sql import functions as F\n\ngrid = stores",
  "solution": "from pyspark.sql import functions as F\n\ngrid = stores.crossJoin(dates)\nprint(grid.count())",
  "explanation": "The cross join creates every combination, so the count is the product of both row counts."
}
```

## Summary

Cross joins produce all combinations and grow multiplicatively. Self joins compare a table with itself and need aliases plus careful conditions to avoid duplicate pairs. For point-in-time lookups, Spark 4.3 `ASOF JOIN` replaces inequality self-joins and window deduplication.

See also [Point-in-time matching with SQL ASOF JOIN](../../cookbook.html#n-005) — runnable version in the PySpark Cookbook.
