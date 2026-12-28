---
title: Join Interview Questions
summary: Join types, duplicate keys, null keys, broadcast joins and skew, with model answers.
minutes: 26
level: Interview
tags: [interview, joins, pyspark]
---

## What is it?

Join questions test whether you can combine two datasets without losing rows, duplicating them, or exploding the cluster. Topics: join types, duplicate and null keys, broadcast and shuffle joins, skew, self joins.

## Example

Orders join to customers, but someone reloaded customers twice so `C-1` appears twice. Joined revenue becomes 300 instead of 175. Deduplicate the dimension and check row counts.

## How it works

A join matches rows on a key; the join type decides which rows survive. Spark picks broadcast hash (one side fits in memory), shuffle hash (one side much smaller) or sort-merge (both large).

1. **Join types.** Inner: matches only. Left: all left rows, right side null when missing; right and full/outer extend this. `left_semi`: left rows with a match, left columns only; `left_anti`: left rows without a match. Cross: every pair (n × m). Semi and anti never multiply rows. A self join joins a DataFrame to itself with aliases.
2. **Duplicate and null keys.** A non-unique key multiplies rows; check with `groupBy(key).count().filter("count > 1")`, then dedupe or aggregate. A left join keeps left row count only if the right key is unique. `null` never equals `null`; null-key rows disappear from an inner join. Use `eqNullSafe` or coalesce to a sentinel.
3. **Rows without a match.** `a.join(b, on="id", how="left_anti")` gives rows in A not B; `a.subtract(b)` deduplicates and compares all columns. Customers with no orders: `left_anti`, or left join then `IS NULL`.
4. **Broadcast vs shuffle.** Spark broadcasts when one side is under `spark.sql.autoBroadcastJoinThreshold` (10 MB default); force with `F.broadcast(df)` or a SQL hint, or disable it when too large. Broadcast sends the small table to every executor and avoids shuffling the big table, but is memory-bound. A regular join is wide: both sides redistribute by key and pay network and disk.
5. **Skew and verification.** Skew shows as one oversized task in the Spark UI. Broadcast the small side, salt the hot key, split it, or enable AQE skew join; repartitioning alone does not fix one hot key. Verify by comparing counts, checking key duplicates and nulls, confirming totals, and asserting the grain. `explain` shows the shuffle and sort cost.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Imports aggregate helpers. |
| 3-6 | Builds three orders. |
| 7-10 | Builds customers with a duplicated `C-1` row. |
| 12 | Shows that the inputs are small: 3 and 3 rows. |
| 14 | Performs a plain inner join on the customer key. |
| 15 | Counts the joined rows and sums revenue: both are inflated. |
| 17 | Keeps one row per customer key. |
| 18 | Left joins orders to the clean dimension. |
| 19 | Counts again: 3 rows and the correct revenue. |

Expected output:

```output
orders: 3 customers: 3
after naive join: 5 revenue: 300.0
after dedupe: 3 revenue: 175.0
```

## Common mistakes

- **Joining on a non-unique key.** Many-to-many joins multiply rows; aggregate or dedupe first.
- **Forgetting that nulls do not match.** Orders with a null `customer_id` disappear from an inner join.
- **Filtering a left join in `WHERE`.** It becomes an inner join; move the condition to `ON`.
- **Broadcasting a table that is too large.** Executors run out of memory. Check counts before and after every join.

## Practice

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

Join correctness is key uniqueness, null keys and row counts. Performance is what moves: broadcast small sides, filter early, handle skew, and use semi or anti for existence.

See also [Customers without orders](../../cookbook.html#m-004) — to find customers without any orders.
