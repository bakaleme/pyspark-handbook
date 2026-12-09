---
title: Join Interview Questions
summary: Join types, duplicate keys, null keys, broadcast joins and skew, with model answers.
minutes: 26
level: Interview
tags: [interview, joins, pyspark]
---

## What is it?

Join questions test whether you can combine two datasets without losing rows, duplicating
them, or exploding the cluster. The common topics are:

- inner, left, right, full, semi, anti and cross joins
- duplicate keys and row multiplication
- null join keys
- broadcast joins
- shuffle joins and skew
- self joins

## Why do we need it?

Joins are where pipelines silently break. A duplicated dimension key can double your
revenue; a null key can drop 10% of orders; a skewed join can keep a job running all night.
Interviewers ask about joins because the failure modes are visible in real production
numbers.

## A simple real-world example

Orders are joined to a customers table. Someone reloaded customers twice, so `C-1` appears
in two rows. The joined revenue is now 300 instead of 175. Nothing failed, no exception, no
null: just a wrong dashboard. The fix is to deduplicate the dimension before joining and to
check the row count after every join.

## How it works

A join matches rows from two sides on a key. Which rows survive depends on the join type:

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">orders</span><span class="flow-arrow">inner join →</span><span class="flow-box">only matches</span></div>
  <div class="flow-row"><span class="flow-box">orders</span><span class="flow-arrow">left join →</span><span class="flow-box">all orders + nulls</span></div>
  <div class="flow-row"><span class="flow-box">orders</span><span class="flow-arrow">left semi →</span><span class="flow-box">orders with a match</span></div>
  <div class="flow-row"><span class="flow-box">orders</span><span class="flow-arrow">left anti →</span><span class="flow-box flow-box-accent">orders without a match</span></div>
  <figcaption>Semi and anti return only the left columns; they never multiply rows.</figcaption>
</figure>

Physically, Spark picks a strategy:

| Strategy | When | Cost |
| --- | --- | --- |
| Broadcast hash join | One side fits in memory | No shuffle of the big side |
| Shuffle hash join | One side is much smaller | Shuffle both sides |
| Sort-merge join | Both sides are large | Shuffle and sort both sides |

## PySpark syntax

```python
# Column name is shared: join on "customer_id"
df.join(other, on="customer_id", how="inner")

# Different names or extra conditions
df.join(other, df.id == other.order_id, how="left")

# Join types
how = "inner"      # also "left", "right", "full", "outer"
how = "left_semi"  # left rows that have a match, left columns only
how = "left_anti"  # left rows without a match
how = "cross"

# Force a broadcast for a small table
df.join(F.broadcast(dimension), on="id", how="left")
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [(1, "C-1", 100.0), (2, "C-2", 50.0), (3, "C-1", 25.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [("C-1", "Ada", "Paris"), ("C-2", "Grace", "London"), ("C-1", "Ada", "Paris")],
    ["customer_id", "name", "city"],
)

print("orders:", orders.count(), "customers:", customers.count())

joined = orders.join(customers, on="customer_id", how="inner")
print("after naive join:", joined.count(), "revenue:", joined.agg(F.sum("amount")).first()[0])

deduped = customers.dropDuplicates(["customer_id"])
fixed = orders.join(deduped, on="customer_id", how="left")
print("after dedupe:", fixed.count(), "revenue:", fixed.agg(F.sum("amount")).first()[0])
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports aggregate helpers. |
| 3–6 | Builds three orders. |
| 7–10 | Builds customers with a duplicated `C-1` row. |
| 12 | Shows that the inputs are small: 3 and 3 rows. |
| 14 | Performs a plain inner join on the customer key. |
| 15 | Counts the joined rows and sums revenue: both are inflated. |
| 17 | Keeps one row per customer key. |
| 18 | Left joins orders to the clean dimension. |
| 19 | Counts again: 3 rows and the correct revenue. |

## Sample input

```text
orders                          customers
+--------+-----------+------+   +-----------+-----+------+
|order_id|customer_id|amount|   |customer_id| name|  city|
+--------+-----------+------+   +-----------+-----+------+
|       1|        C-1| 100.0|   |        C-1|  Ada| Paris|
|       2|        C-2|  50.0|   |        C-2|Grace|London|
|       3|        C-1|  25.0|   |        C-1|  Ada| Paris|
+--------+-----------+------+   +-----------+-----+------+
```

## Expected output

```output
orders: 3 customers: 3
after naive join: 5 revenue: 300.0
after dedupe: 3 revenue: 175.0
```

## Common mistakes

- **Joining on a non-unique key.** Many-to-many joins multiply rows. Aggregate or dedupe first.
- **Forgetting that nulls do not match.** Orders with a null `customer_id` disappear from an
  inner join.
- **Filtering a left join in `WHERE`.** It becomes an inner join; move the condition to `ON`.
- **Ambiguous column names.** Two `name` columns after the join; select with aliases.
- **Assuming a left join keeps the left row count.** It keeps the count only if the right key
  is unique.
- **Broadcasting a table that is too large.** Executors run out of memory.
- **Not checking counts.** Always compare before and after.

## Performance tips

- Broadcast dimensions under the threshold (`spark.sql.autoBroadcastJoinThreshold`).
- Filter and select before the join to shrink the shuffle.
- Join on the same data type; an implicit cast can disable partition pruning.
- Repartition by the join key before a large shuffle join.
- Handle skew with AQE skew join, salting, or broadcasting the hot side.
- Prefer a semi/anti join when you do not need the right columns.
- Watch `Exchange` and `Sort` in `explain` to see what the join costs.

## Interview questions

**1. What are the join types in Spark?**

Inner (matches only), left (all left rows plus matches), right, full/outer (all rows from
both sides), left semi (left rows with a match, left columns only), left anti (left rows
without a match), and cross (every pair).

**2. Why did my row count grow after a join?**

The join key is not unique on at least one side, so one row matches several. Check with
`df.groupBy(key).count().filter("count > 1")`, then aggregate or dedupe before joining.

**3. How do null keys behave in a join?**

`null` never equals `null` in a normal join, so those rows do not match. Use
`df.join(other, df.k.eqNullSafe(other.k))` to match nulls, or coalesce them to a sentinel.

**4. Left join vs left semi join?**

A left join returns left rows plus all right columns, and multiplies rows when the right
side has duplicates. A left semi join returns each matching left row once, with left columns
only. Use semi when you only need to know a match exists.

**5. How do you find rows in A that are not in B?**

`a.join(b, on="id", how="left_anti")`. `a.subtract(b)` also works but deduplicates and
compares all columns.

**6. When does Spark broadcast a join?**

When one side is under `spark.sql.autoBroadcastJoinThreshold` (10 MB by default) and the
join is eligible. You can force it with `F.broadcast(df)` or a SQL hint, and disable it when
the table is too big.

**7. Broadcast vs shuffle join?**

Broadcast sends the small table to every executor and avoids shuffling the big table. It is
fast but memory-bound. Shuffle joins survive any size but pay network and disk costs.

**8. How do you handle a skewed join?**

Detect one oversized partition in the Spark UI. Then: broadcast the small side, salt the hot
key, split the hot key into separate jobs, or enable AQE skew join handling. Repartitioning
alone does not fix a single hot key.

**9. What is a self join?**

Joining a DataFrame to itself, often with aliases: employees to their managers.

```python
e = employees.alias("e")
m = employees.alias("m")
e.join(m, F.col("e.manager_id") == F.col("m.id"), "left") \
 .select(F.col("e.name").alias("employee"), F.col("m.name").alias("manager"))
```

**10. What is a cross join and when is it useful?**

Every row on the left paired with every row on the right: n × m rows. Useful for date spines or parameter grids, dangerous on large tables without a filter.

**11. Why is a join a wide transformation?**

Both sides must be redistributed by key so matching rows land in the same partition. That
redistribution is a shuffle.

**12. How would you verify a join is correct?**

Compare input and output counts, check the key for duplicates and nulls, check that totals
are unchanged, and assert the expected grain (one row per order, for example).

## Practice exercises

```quiz
{
  "question": "Orders has 100 rows and customers has 3 rows for customer C-1 (a duplicate key). You inner join on customer_id. What happens to C-1 orders?",
  "options": ["They stay 100 rows total", "Each C-1 order appears 3 times", "They are dropped", "The join fails"],
  "answer": 1,
  "explanation": "Every matching pair is emitted, so each C-1 order multiplies by 3. Deduplicate the dimension or aggregate it first."
}
```

```exercise
{
  "title": "Customers with no orders",
  "prompt": "Return customers with at least one column from the customer table but no matching order. Use a left anti join.",
  "starter": "result = customers.join(orders, on=\"customer_id\", how=...)\nresult.show()",
  "solution": "result = customers.join(orders, on=\"customer_id\", how=\"left_anti\")\nresult.show()",
  "explanation": "A left anti join keeps left rows with no match and returns only left columns, so no duplicates are possible."
}
```

## Summary

Join correctness comes down to three checks: key uniqueness, key nulls and row counts. Join
performance comes down to what moves: broadcast the small side, filter early and handle
skew. Choose semi or anti when you only need existence.

See also [Customers without orders](../../cookbook.html#m-004) — to find customers without any orders.
