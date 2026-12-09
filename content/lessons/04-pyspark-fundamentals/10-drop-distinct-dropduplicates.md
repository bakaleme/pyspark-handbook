---
title: drop, distinct and dropDuplicates
summary: Remove unneeded columns and repeated rows safely.
minutes: 12
level: Beginner
tags: [pyspark, cleaning, deduplication]
---

## What is it?

- `drop(...)` removes whole columns.
- `distinct()` removes repeated rows, comparing every column.
- `dropDuplicates(subset)` removes repeated rows, comparing only the given columns. Its pandas-style alias is `drop_duplicates(subset=[...])`.

```python
df.drop("notes")
df.distinct()
df.dropDuplicates(["customer_id"])
```

## Why do we need it?

Real data repeats. A retried job writes the same order twice. A join multiplies rows. A log collector sends the same event again. Duplicates inflate counts and sums, and they make joins explode. Removing them (and dropping columns you do not need) is a basic cleaning step.

## A simple real-world example

An orders feed contains:

```text
O-1, 7, 59.90, paid
O-2, 3, 120.00, paid
O-1, 7, 59.90, paid    <- retried write
O-3, 7, 20.00, new
```

Four rows, but only three distinct orders.

## How it works

```diagram
{"name": "shuffle", "caption": "Deduplication needs rows with the same key on the same machine, so it shuffles.", "alt": "Rows redistributed by key across partitions before duplicates are removed"}
```

`drop` only changes the projection: it is narrow and cheap.

`distinct` and `dropDuplicates` must compare rows that may live on different machines. Spark performs a **shuffle** (hash exchange), groups equal rows, and keeps one per group.


For `dropDuplicates`, the key is the subset of columns. Which row survives? An arbitrary one. If you need "the latest", you need an ordering, which window functions provide later in the course.

**Combining datasets first: `union()` vs `unionByName()`.** Deduplication often starts by stacking two feeds. `union()` stacks rows by column **position**: if the second feed lists columns in a different order, values land in the wrong columns — silently scrambling them when the types line up, for example a `name` value appearing under `city`. `unionByName()` aligns by column **name**, so column order does not matter, and `allowMissingColumns=True` fills columns that one side lacks with `NULL`. Prefer `unionByName()` whenever the feeds come from different files or teams, then deduplicate the combined result (the example below does exactly this).

## PySpark syntax

```python
from pyspark.sql import functions as F

df.drop("notes", "raw_payload")      # columns
df.distinct()                       # all columns
df.dropDuplicates()                 # same as distinct
df.dropDuplicates(["customer_id"])   # key columns
df.drop_duplicates(subset=["customer_id"])  # pandas-style alias for dropDuplicates
df.select("customer_id", "city").distinct()   # distinct on a subset

left.union(right)                    # stacks by POSITION: wrong order scrambles values
left.unionByName(right)              # aligns by NAME: column order does not matter
left.unionByName(right, allowMissingColumns=True)  # missing columns become NULL
```

## Commonly used code

```python
orders = spark.createDataFrame(
    [("O-1", 7, 59.90, "paid"), ("O-2", 3, 120.00, "paid"),
     ("O-1", 7, 59.90, "paid"), ("O-3", 7, 20.00, "new")],
    ["order_id", "customer_id", "amount", "status"],
)
print("before:", orders.count())
print("distinct rows:", orders.distinct().count())
print("unique order ids:", orders.dropDuplicates(["order_id"]).count())
orders.dropDuplicates(["order_id"]).show()

feed2 = spark.createDataFrame(
    [("new", 20.00, 7, "O-3")],
    ["status", "amount", "customer_id", "order_id"],
)
combined = orders.unionByName(feed2)
combined.drop_duplicates(subset=["order_id"]).show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Starts creating the orders DataFrame. |
| 2 | Adds the first two rows, including one O-1. |
| 3 | Adds the repeated O-1 and a new O-3. |
| 4 | Names the four columns. |
| 5 | Closes the DataFrame creation. |
| 6 | Counts all rows: 4. |
| 7 | Counts distinct whole rows: 3. |
| 8 | Counts one row per `order_id`: 3. |
| 9 | Shows one row per `order_id`. |
| 11 | Starts a second feed whose columns are in a different order, as often happens with another file or team. |
| 12 | Adds one row that duplicates `O-3`, written in the second feed's column order. |
| 13 | Names the columns in that different order. |
| 14 | Closes the second DataFrame. |
| 15 | Stacks the feeds aligned by column name, so values land in the right columns despite the different order. (Plain `union()` would align by position.) |
| 16 | Deduplicates the combined data with the pandas-style alias `drop_duplicates(subset=...)`, keeping one row per `order_id`, and shows it. |

## Sample input

```text
order_id | customer_id | amount | status
O-1      | 7           | 59.90  | paid
O-2      | 3           | 120.00 | paid
O-1      | 7           | 59.90  | paid
O-3      | 7           | 20.00  | new
```

## Expected output

```output
before: 4
distinct rows: 3
unique order ids: 3
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|     O-1|          7|  59.9|  paid|
|     O-2|          3| 120.0|  paid|
|     O-3|          7|  20.0|   new|
+--------+-----------+------+------+
+--------+-----------+------+------+
|order_id|customer_id|amount|status|
+--------+-----------+------+------+
|     O-1|          7|  59.9|  paid|
|     O-2|          3| 120.0|  paid|
|     O-3|          7|  20.0|   new|
+--------+-----------+------+------+
```

Row order is not guaranteed; only the set of rows is.

## Common mistakes

- **Confusing `drop` with `dropDuplicates`.** One removes columns, the other removes rows.
- **Using `distinct()` when one business key matters.** Two rows can differ in one column and both survive.
- **Expecting a specific row from `dropDuplicates`.** The choice is arbitrary. Use a window with an order when it matters.
- **Deduplicating after aggregating.** The counts are already wrong by then. Deduplicate first.
- **Deduplicating on a column that does not exist.** You get an `AnalysisException`.
- **Assuming row order survives.** It never does.
- **Using `union()` when column orders differ.** `union()` stacks by position and can silently scramble values (for example a city under the name column). Use `unionByName()` to align by name, with `allowMissingColumns=True` only when the missing columns should become `NULL`.

## Performance tips

- Drop unused columns before deduplicating: narrower rows shuffle faster.
- Prefer `dropDuplicates(["key"])` over `distinct()` on wide rows.
- If you only need counts, `countDistinct` in an aggregation can be cheaper than a full dedupe.
- Deduplicating at the source (or with an idempotent write) is cheaper than fixing it downstream.
- A shuffle is expensive: check the Spark UI for exchange stages when tuning.

## Interview questions

1. What is the difference between `distinct()` and `dropDuplicates(["id"])`?
2. Which row does `dropDuplicates` keep?
3. How would you keep the latest row per customer instead?
4. Does `distinct()` trigger a shuffle? Why?
5. How do you deduplicate on all columns except one?
6. What is the difference between `union()` and `unionByName()`, and what does `drop_duplicates(subset=[...])` mean in PySpark?

## Practice exercises

```quiz
{
  "question": "What does df.dropDuplicates([\"customer_id\"]) guarantee?",
  "options": [
    "The row with the highest customer_id is kept",
    "Exactly one row per customer_id, chosen arbitrarily",
    "All customers appear, including duplicates",
    "The first row in file order is always kept"
  ],
  "answer": 1,
  "explanation": "Deduplication by the subset leaves one row per key, but which row survives is not defined without an ordering."
}
```

```exercise
{
  "title": "Keep one row per transaction",
  "prompt": "A transactions DataFrame has txn_id, customer_id, amount, txn_time and status. Return one row per txn_id.",
  "starter": "result = transactions",
  "solution": "result = transactions.dropDuplicates([\"txn_id\"])",
  "explanation": "dropDuplicates with the business key keeps one row per transaction. If you needed the latest row, you would order by txn_time in a window."
}
```

## Summary

`drop` removes columns; `distinct` and `dropDuplicates` (alias `drop_duplicates(subset=[...])`) remove repeated rows. Both deduplication methods shuffle the data and keep an arbitrary survivor per key. When stacking feeds first, prefer `unionByName()` over positional `union()`, then deduplicate the combined result. Use a key-based dedupe for real business rules, and remember that order is never guaranteed.

See also [Remove duplicates on chosen columns](../../cookbook.html#a-012) — to remove duplicates on chosen columns.
