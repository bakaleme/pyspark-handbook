---
title: Left Semi and Left Anti Joins
summary: Test for existence without multiplying rows or dragging columns along.
minutes: 11
level: Beginner
tags: [pyspark, joins, semi, anti]
---

## What is it?

- `left_semi`: keep left rows that have at least one match on the right. Return **only left columns**.
- `left_anti`: keep left rows that have **no** match on the right. Return only left columns.

```python
customers.join(orders, "customer_id", "left_semi")
customers.join(orders, "customer_id", "left_anti")
```

They are the SQL equivalents of `WHERE EXISTS (...)` and `WHERE NOT EXISTS (...)`.

Notes on the names:

- `"anti"` is a shorthand alias for `"left_anti"` — both spellings work and mean the same.
- Standard SQL has no single `ANTI` keyword. In SQL you write the anti pattern as
  `NOT EXISTS (...)` or as `LEFT JOIN ... WHERE right.key IS NULL`; in PySpark, `"left_anti"`
  (or `"anti"`) says it in one word.

## Why do we need it?

Sometimes you only care *whether* a match exists, not the matching data. An inner join would repeat a customer once per order; a semi join returns each customer once. An anti join answers "which customers never ordered?" cleanly, without the null-filter trick of a left join.

## A simple real-world example

A marketing team wants:

- active customers: those with at least one order → semi
- dormant customers: those with no orders → anti

Both lists keep the customer columns, with no order columns and no duplicates.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">customers: 7, 3, 5</span><span class="flow-arrow">orders: 7, 7, 3 →</span><span class="flow-box">left semi</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">7, 3</span></div>
  <div class="flow-row"><span class="flow-box">customers: 7, 3, 5</span><span class="flow-arrow">orders: 7, 7, 3 →</span><span class="flow-box">left anti</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">5</span></div>
  <figcaption>Two orders for customer 7 still produce one row in the semi join.</figcaption>
</figure>

1. Spark builds the join on the key.
2. For semi, a left row is emitted once if any right row matches.
3. For anti, a left row is emitted once if no right row matches.
4. Right-side columns are never part of the output.


Null keys never match, so a left row with a null key always survives an anti join.

`right_semi` and `right_anti` do not exist.

## PySpark syntax

```python
df_left.join(df_right, "id", "left_semi")
df_left.join(df_right, "id", "left_anti")
df_left.join(df_right, "id", "anti")          # shorthand alias for "left_anti"

# With a condition
df_left.join(df_right, df_left.id == df_right.id, "left_anti")
```

**Spark 4.3 NULL-key skew:** if many rows have a `NULL` join key, an outer join or a left
anti join can pile all of them onto one reducer. Opt in to spreading those keys:

```python
spark.conf.set("spark.sql.shuffle.spreadNullJoinKeys.enabled", "true")
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1-4 | Creates three customers. |
| 5-8 | Creates three orders, two of them for customer 7. |
| 9 | Semi join: customers 7 and 3 have orders, each appears once. |
| 10 | Anti join: only customer 5 has no order. |

## Sample input

```text
customers                      orders
customer_id | name             order_id | customer_id
7           | Ada              101      | 7
3           | Bola             102      | 7
5           | Chen             103      | 3
```

## Expected output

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

- **Expecting right-side columns**: semi and anti return left columns only.
- **Using an inner join and then dropping duplicates**: the semi join is simpler and cheaper.
- **Using a left join plus `isNull` for anti**: it works, but duplicates on the right can break it unless you deduplicate first.
- **Forgetting null keys**: they are treated as non-matching.
- **Trying `right_semi`**: it does not exist. Swap the DataFrames instead.
- **Confusing anti with `except`**: `except` compares whole rows; anti compares on a key.

## Performance tips

- Semi and anti do not multiply rows, so they shuffle less data than an inner join followed by `distinct`.
- Broadcast the right side if it is small.
- Filter the left side first.
- They are a good replacement for `IN` / `NOT EXISTS` subqueries.
- Watch skew on hot keys, as with any join.
- Many `NULL` keys? Enable Spark 4.3 `spark.sql.shuffle.spreadNullJoinKeys.enabled=true`
  (opt-in, off by default) so outer/left-anti joins spread NULL keys across reducers
  instead of skewing onto one.

## Interview questions

1. What is the difference between a left semi join and an inner join?
2. How do you express "customers without orders"?
3. Do semi joins return right-side columns?
4. How do null keys behave in anti joins?
5. Is there a right semi join?

## Practice exercises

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

Semi and anti joins answer existence questions. Semi keeps matching left rows once; anti keeps non-matching left rows once. They return only left columns, avoid row multiplication and are cheaper than join-then-deduplicate.

See also [Left semi join: keep matching left rows only](../../cookbook.html#e-005) — to keep only the left rows that have a match.
