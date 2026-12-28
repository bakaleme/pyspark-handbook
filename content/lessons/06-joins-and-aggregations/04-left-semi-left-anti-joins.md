---
title: Left Semi and Left Anti Joins
summary: Test for existence without multiplying rows or dragging columns along.
minutes: 11
level: Beginner
tags: [pyspark, joins, semi, anti]
---

## What is it?

`left_semi` keeps left rows that have at least one match on the right. `left_anti` keeps left rows with no match on the right. Both return only left columns. `"anti"` is a shorthand alias for `"left_anti"`. They are the SQL equivalents of `WHERE EXISTS` and `WHERE NOT EXISTS`.

## Example

A marketing team wants two lists: active customers with at least one order, and dormant customers with no orders. Both lists keep only customer columns, with no order columns and no duplicates.

## How it works

1. Spark builds the join on the key.
2. For semi, a left row is emitted once if any right row matches.
3. For anti, a left row is emitted once if no right row matches.
4. Right-side columns are never part of the output.

- Null keys never match, so a left row with a null key always survives an anti join.
- `right_semi` and `right_anti` do not exist; swap the DataFrames instead.
- Spark 4.3 can spread many null join keys across reducers with `spark.conf.set("spark.sql.shuffle.spreadNullJoinKeys.enabled", "true")`, which is opt-in and off by default.

## Code

Input: three customers and three orders, two of them for customer 7.

```python
customers = spark.createDataFrame(
    [(7, "Ada"), (3, "Bola"), (5, "Chen")],
    ["customer_id", "name"],
)
orders = spark.createDataFrame(
    [(101, 7), (102, 7), (103, 3)],
    ["order_id", "customer_id"],
)
customers.join(orders, "customer_id", "left_semi").show()
customers.join(orders, "customer_id", "left_anti").show()
```

| Line | What it does |
| --- | --- |
| 1-4 | Creates three customers. |
| 5-8 | Creates three orders, two of them for customer 7. |
| 9 | Semi join: customers 7 and 3 have orders, each appears once. |
| 10 | Anti join: only customer 5 has no order. |

Expected output:

```output
+-----------+----+
|customer_id|name|
+-----------+----+
|          7| Ada|
|          3|Bola|
+-----------+----+

+-----------+----+
|customer_id|name|
+-----------+----+
|          5|Chen|
+-----------+----+
```

## Common mistakes

- **Expecting right-side columns.** Semi and anti return left columns only.
- **Using an inner join and then dropping duplicates.** The semi join is simpler and cheaper.
- **Using a left join plus `isNull` for anti.** Duplicate right matches can break it unless you deduplicate first.
- **Confusing anti with `except`.** `except` compares whole rows; anti compares on a key.

## Practice

```quiz
{
  "question": "Customer 7 has three orders. How many rows does a left semi join return for customer 7?",
  "options": ["0", "1", "3", "Depends on the order columns"],
  "answer": 1,
  "explanation": "A semi join emits each matching left row at most once, regardless of how many right rows match."
}
```

```exercise
{
  "title": "Products never ordered",
  "prompt": "Products (product_id, name) and order_items (item_id, product_id) are given. Return the products with no matching order item.",
  "starter": "result = products",
  "solution": "result = products.join(order_items, \"product_id\", \"left_anti\")",
  "explanation": "left_anti keeps left rows without a match and returns only product columns."
}
```

## Summary

Semi and anti joins answer existence questions. Semi keeps matching left rows once, anti keeps non-matching left rows once, and both return only left columns. They avoid row multiplication and are cheaper than join-then-deduplicate.

See also [Left semi join: keep matching left rows only](../../cookbook.html#e-005) — to keep only the left rows that have a match.
