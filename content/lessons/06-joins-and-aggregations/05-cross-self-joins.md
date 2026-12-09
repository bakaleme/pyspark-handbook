---
title: Cross and Self Joins
summary: Combine every row with every row, or join a table to itself with aliases.
minutes: 12
level: Intermediate
tags: [pyspark, joins, cross, self-join]
---

## What is it?

- **Cross join**: every row from the left paired with every row from the right. No condition. If the left has `m` rows and the right has `n`, the result has `m × n` rows.
- **Self join**: a DataFrame joined with itself. You need aliases so Spark can tell the two sides apart.
- **ASOF join (Spark 4.3, SQL)**: a point-in-time join. Each left row matches at most one right row — the closest one satisfying a single inequality, such as the most recent prior quote.

```python
left.crossJoin(right)
employees.alias("a").join(employees.alias("b"), F.col("a.id") < F.col("b.id"))
```

## Why do we need it?

Cross joins fill gaps: every store × every date, even when a store had no sales. They also generate combinations for testing. Self joins compare rows of the same table: employees with peers in the same department, products often bought together, or a hierarchy of manager and employee.

## A simple real-world example

A retail report needs every department × every month, including months with zero sales. A cross join of the two small dimension lists creates the complete grid; a left join then attaches sales.

An HR question needs pairs of employees in the same department. A self join with `a.id < b.id` produces each unordered pair once.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">left: 3 rows</span><span class="flow-arrow">×</span><span class="flow-box">right: 4 rows</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">12 rows</span></div>
  <div class="flow-row"><span class="flow-box">pairs (a, b) with a.id &lt; b.id</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">each unordered pair once</span></div>
  <figcaption>Cross joins multiply. Always know the size of both sides before running one.</figcaption>
</figure>

- A cross join has no key, so Spark cannot shuffle by key. It may broadcast one side or use a nested-loop join.
- A self join is an ordinary join; the aliases become table qualifiers: `a.department`, `b.department`.
- Without a condition, a self join is a cross join of the table with itself.

### ASOF JOIN: the closest prior row, without the self-join pile-up (Spark 4.3)

Point-in-time matching used to mean an inequality self-join plus deduplication: join trades to every quote with `t.ts >= q.ts` and the same symbol, then window-sort and keep `row_number() = 1`. That produces every candidate pair before throwing almost all of them away.

Spark 4.3 `ASOF JOIN ... MATCH_CONDITION` does the same lookup directly and returns **at most one right row per left row**:

```sql
SELECT t.trade_id, q.price
FROM trades t
ASOF JOIN quotes q
  MATCH_CONDITION (t.ts >= q.ts)
  ON t.symbol = q.symbol
```

Each trade gets the most recent prior quote for its symbol (`t.ts >= q.ts` picks the largest quote time not after the trade). The single inequality goes in `MATCH_CONDITION`; the equality goes in `ON`. `LEFT ASOF JOIN` keeps left rows with no match (right columns null); plain `ASOF JOIN` drops them. It is opt-in: set `spark.sql.join.asofJoin.enabled=true`.

## PySpark syntax

```python
from pyspark.sql import functions as F

left.crossJoin(right)
left.join(right, how="cross")             # same result

employees.alias("a").join(
    employees.alias("b"),
    (F.col("a.department") == F.col("b.department")) & (F.col("a.id") < F.col("b.id")),
)

employees.alias("e").join(
    departments.alias("d"),
    F.col("e.dept_id") == F.col("d.dept_id"),
    "left",
)
```

Spark 4.3 ASOF join (SQL; opt-in):

```sql
SET spark.sql.join.asofJoin.enabled=true;

SELECT t.trade_id, t.ts AS trade_ts, q.ts AS quote_ts, q.price
FROM trades t
ASOF JOIN quotes q
  MATCH_CONDITION (t.ts >= q.ts)
  ON t.symbol = q.symbol;

-- LEFT ASOF JOIN keeps trades with no prior quote, price null:
SELECT t.trade_id, q.price
FROM trades t
LEFT ASOF JOIN quotes q
  MATCH_CONDITION (t.ts >= q.ts)
  ON t.symbol = q.symbol;
```

## Commonly used code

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

## Line-by-line explanation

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

## Sample input

```text
employees
id | name | department  | salary
1  | Ada  | Engineering | 120000
2  | Bola | Engineering | 90000
3  | Chen | Sales       | 105000

trades: (1, AAPL, 2024-01-15 10:05:00), (2, AAPL, 2024-01-15 09:15:00), (3, MSFT, 2024-01-15 10:05:00)
quotes: (AAPL, 2024-01-15 09:00:00, 100.0), (AAPL, 2024-01-15 10:00:00, 105.0)
```

## Expected output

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

- **A self join without aliases**: Spark cannot tell which `id` you mean.
- **Forgetting `a.id < b.id`**: you get both `(Ada, Bola)` and `(Bola, Ada)`, plus `(Ada, Ada)`.
- **Accidental cross join**: a missing or always-true join condition pairs everything.
- **Cross joining large tables**: 1,000,000 × 1,000,000 rows is not going to fit.
- **Referencing unqualified columns** after aliasing: use `a.col` and `b.col`.
- **Expecting null keys to match** in a self join.
- **Putting the equality inside `MATCH_CONDITION`**: it accepts one inequality (`>=`, `>`, `<=`, `<`) only. Put `t.symbol = q.symbol` in `ON`, after the `MATCH_CONDITION`.
- **Forgetting the opt-in**: ASOF joins fail at parse time until `spark.sql.join.asofJoin.enabled=true` is set.
- **Expecting deterministic ties**: if two right rows share the closest match value, either may win. Add a tie-breaker key in `ON`.

## Performance tips

- Cross joins scale multiplicatively: use them only when one side is small.
- Filter both sides before joining.
- Broadcast the small side when possible.
- For "top N per group" or "latest per key", window functions are usually better than self joins.
- Always inspect the row counts before and after.
- For point-in-time matching ("latest prior quote/price/rate"), prefer Spark 4.3 `ASOF JOIN` over an inequality join plus `row_number()` deduplication: it returns at most one right row per left row and never materialises every candidate pair. Use `LEFT ASOF JOIN` when unmatched left rows must survive with null right columns.

## Interview questions

1. What is the difference between a cross join and an inner join?
2. When is a cross join useful?
3. Why do self joins need aliases?
4. How do you avoid duplicate pairs in a self join?
5. What is the row count of `m`-row × `n`-row cross join?
6. How does `ASOF JOIN ... MATCH_CONDITION (t.ts >= q.ts) ON t.symbol = q.symbol` replace an inequality self-join with window deduplication, and what must you enable first?

## Practice exercises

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

Cross joins produce all combinations and grow multiplicatively. Self joins compare a table with itself and require aliases plus careful conditions to avoid duplicate pairs. Both are powerful on small inputs and dangerous on large ones. For point-in-time lookups, Spark 4.3 `ASOF JOIN` with `MATCH_CONDITION` returns the closest prior (or next) row per left row directly, replacing expensive inequality self-joins and window deduplication. Runnable version: [Point-in-time matching with SQL ASOF JOIN](../../cookbook.html#n-005) in the PySpark Cookbook.
