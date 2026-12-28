---
title: Inner, Left, Right and Full Joins
summary: Match rows between DataFrames, including unmatched ones.
minutes: 14
level: Beginner
tags: [pyspark, joins, dataframe]
video: joins
videoCaption: "Inner, left, right and full joins on the same two tables."
chapters:
  - { time: 0, label: "A join combines rows from two tables on a key" }
  - { time: 5, label: "Inner join" }
  - { time: 15, label: "Left join" }
  - { time: 25, label: "Right join" }
  - { time: 35, label: "Full join" }
  - { time: 44, label: "The join type decides which unmatched rows s…" }
---

## What is it?

A **join** combines rows from two DataFrames based on a condition. `inner` keeps only matching rows, `left` keeps all left rows plus matches, `right` keeps all right rows plus matches, and `full` keeps all rows from both sides. Joining on a key name merges that key into one column.

## Example

Orders reference customers by id. Some orders have a customer missing from the customer table, and some customers have no orders. The join type decides whether unmatched rows disappear or survive with nulls.

## How it works

1. Spark reads the join condition (key columns or an expression).
2. It chooses a strategy: broadcast, sort-merge or shuffle hash join.
3. Rows with equal keys are paired.
4. In outer joins, unmatched rows are kept and the other side's columns become null.

- Null keys never match each other.
- Duplicate keys multiply rows: 2 matching rows on the left and 3 on the right produce 6.
- Joining on a list of key names merges those columns into one.

## Code

Input: three orders and three customers, with one unmatched key on each side.

```python
orders = spark.createDataFrame(
    [("O-1", 7, 59.9), ("O-2", 3, 120.0), ("O-3", 99, 20.0)],
    ["order_id", "customer_id", "amount"],
)
customers = spark.createDataFrame(
    [(7, "Ada", "Lagos"), (3, "Bola", "Abuja"), (5, "Chen", "Lagos")],
    ["customer_id", "name", "city"],
)
print("inner:", orders.join(customers, "customer_id").count())
print("left:", orders.join(customers, "customer_id", "left").count())
print("right:", orders.join(customers, "customer_id", "right").count())
print("full:", orders.join(customers, "customer_id", "full").count())
orders.join(customers, "customer_id", "left").show()
```

| Line | What it does |
| --- | --- |
| 1-4 | Creates three orders: two with known customers, one with id 99. |
| 5-8 | Creates three customers: 7, 3 and one with no orders (5). |
| 9 | Inner join count: only 7 and 3 match, so 2. |
| 10 | Left join count: all three orders survive, so 3. |
| 11 | Right join count: all three customers survive, so 3. |
| 12 | Full join count: 7, 3, 99 and 5, so 4. |
| 13 | Shows the left join, including the null customer. |

Expected output:

```output
inner: 2
left: 3
right: 3
full: 4
+-----------+--------+------+----+-----+
|customer_id|order_id|amount|name| city|
+-----------+--------+------+----+-----+
|          7|     O-1|  59.9| Ada|Lagos|
|          3|     O-2| 120.0|Bola|Abuja|
|         99|     O-3|  20.0|null| null|
+-----------+--------+------+----+-----+
```

## Common mistakes

- **Forgetting the join type.** The default is inner, so unmatched rows silently disappear.
- **Multiplying rows with duplicate keys.** Check counts on both sides before joining.
- **Expecting null keys to match.** They never do. Replace them or handle them separately.
- **Using a left join to find missing rows but forgetting to filter on null afterwards.**

## Practice

```quiz
{
  "question": "Which join keeps every row from the left DataFrame, even without a match?",
  "options": ["inner", "left", "right", "left_semi"],
  "answer": 1,
  "explanation": "A left (outer) join keeps all left rows; unmatched ones get nulls for the right columns."
}
```

```exercise
{
  "title": "Unmatched customers",
  "prompt": "Using a left join of orders and customers on customer_id, keep only rows where the customer is missing and select the order_id.",
  "starter": "joined = orders.join(customers, \"customer_id\", \"left\")\nresult = joined",
  "solution": "from pyspark.sql import functions as F\n\njoined = orders.join(customers, \"customer_id\", \"left\")\nresult = joined.filter(F.col(\"name\").isNull()).select(\"order_id\")",
  "explanation": "After a left join, a null on a right-side column means no match. Filtering on it gives the orphan orders."
}
```

## Summary

Joins recombine related datasets. Inner keeps matches, left and right keep one side entirely, and full keeps everything. Choose the type by what should happen to unmatched rows, and watch for row multiplication and null keys.

See also [Inner join: match orders with customers](../../cookbook.html#e-001) — to match orders with customers in an inner join.
