---
title: drop, distinct and dropDuplicates
summary: Remove unneeded columns and repeated rows safely.
minutes: 12
level: Beginner
tags: [pyspark, cleaning, deduplication]
---

## What is it?

`drop(...)` removes whole columns. `distinct()` removes repeated rows by comparing every column. `dropDuplicates(subset)` removes repeated rows by comparing only the given columns; its pandas-style alias is `drop_duplicates(subset=[...])`.

## Example

An orders feed receives the same order twice after a retried write: `O-1, 7, 59.90, paid` appears twice among four rows. There are four rows but only three distinct orders.

## How it works

```diagram
{"name": "shuffle", "caption": "Deduplication needs rows with the same key on the same machine, so it shuffles.", "alt": "Rows redistributed by key across partitions before duplicates are removed"}
```

`drop` only changes the projection: it is narrow and cheap.

`distinct` and `dropDuplicates` must compare rows that may live on different machines. Spark performs a **shuffle** (hash exchange), groups equal rows, and keeps one per group.

For `dropDuplicates`, the key is the subset of columns. Which row survives? An arbitrary one. If you need "the latest", you need an ordering, which window functions provide later in the course.

When stacking two feeds first, prefer `unionByName()` over `union()`. `union()` stacks rows by column **position**, so a different column order silently scrambles values. `unionByName()` aligns by column **name**, and `allowMissingColumns=True` fills columns one side lacks with `NULL`.

## Code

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
| 15 | Stacks the feeds aligned by column name, so values land in the right columns despite the different order. |
| 16 | Deduplicates the combined data with `drop_duplicates(subset=...)`, keeping one row per `order_id`, and shows it. |

Expected output:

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
- **Expecting a specific row from `dropDuplicates`.** The choice is arbitrary; use a window with an order when it matters.
- **Using `union()` when column orders differ.** It stacks by position and can silently scramble values; use `unionByName()`.

## Practice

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

`drop` removes columns; `distinct` and `dropDuplicates` (alias `drop_duplicates(subset=[...])`) remove repeated rows. Deduplication shuffles the data and keeps an arbitrary survivor per key, so use a key-based dedupe for business rules and prefer `unionByName()` when stacking feeds.

See also [Remove duplicates on chosen columns](../../cookbook.html#a-012) — to remove duplicates on chosen columns.
