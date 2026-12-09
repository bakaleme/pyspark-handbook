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

A **join** combines rows from two DataFrames based on a condition. The four basic types:

| Join | Keeps |
| --- | --- |
| `inner` | only rows with a match on both sides |
| `left` | all left rows, plus matches (nulls when none) |
| `right` | all right rows, plus matches |
| `full` | all rows from both sides |

```python
orders.join(customers, "customer_id", "left")
```

## Why do we need it?

Data is split across tables: orders, customers, products, events. A join puts related facts back together. The type you choose decides whether unmatched rows disappear or survive with nulls, which changes totals and counts.

## A simple real-world example

Orders reference customers by id. Some orders have a customer that is missing from the customer table; some customers have no orders.

- inner: only orders with a known customer
- left: every order, with customer fields when known
- right: every customer, with their orders
- full: everything, matched where possible

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">orders: 7, 3, 99</span><span class="flow-arrow">join on customer_id →</span><span class="flow-box">customers: 7, 3, 5</span></div>
  <div class="flow-row"><span class="flow-box">inner → 7, 3</span><span class="flow-box">left → 7, 3, 99</span><span class="flow-box">right → 7, 3, 5</span><span class="flow-box flow-box-accent">full → 7, 3, 99, 5</span></div>
  <figcaption>The join type decides which unmatched keys survive.</figcaption>
</figure>

1. Spark reads the join condition (key columns or an expression).
2. It chooses a strategy: broadcast, sort-merge or shuffle hash join.
3. Rows with equal keys are paired.
4. In outer joins, unmatched rows are kept and the other side's columns become null.


Key facts:

- Null keys never match each other.
- Duplicate keys multiply rows: 2 matching rows on the left × 3 on the right = 6.
- Joining on a list of key names merges those columns into one.

## PySpark syntax

```python
# Using a key name
left.join(right, on="customer_id", how="inner")

# Using a list of keys
left.join(right, on=["customer_id", "region"], how="left")

# Using a condition
left.join(right, left.customer_id == right.customer_id, how="right")

# Full outer
left.join(right, "customer_id", "full")
```

Allowed types: `inner`, `cross`, `outer`, `full`, `full_outer`, `left`, `left_outer`, `right`, `right_outer`, `left_semi`, `left_anti`.

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1-4 | Creates three orders: two with known customers, one with id 99. |
| 5-8 | Creates three customers: 7, 3 and one with no orders (5). |
| 9 | Inner join count: only 7 and 3 match → 2. |
| 10 | Left join count: all three orders survive → 3. |
| 11 | Right join count: all three customers survive → 3. |
| 12 | Full join count: 7, 3, 99 and 5 → 4. |
| 13 | Shows the left join, including the null customer. |

## Sample input

```text
orders                          customers
order_id | customer_id | amount customer_id | name | city
O-1      | 7           | 59.9   7           | Ada  | Lagos
O-2      | 3           | 120.0  3           | Bola | Abuja
O-3      | 99          | 20.0   5           | Chen | Lagos
```

## Expected output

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

- **Forgetting the join type**: the default is inner, so unmatched rows silently disappear.
- **Multiplying rows with duplicate keys**: check counts on both sides before joining.
- **Expecting null keys to match**: they never do. Replace them or handle separately.
- **Ambiguous columns after the join**: see the duplicate columns lesson.
- **Joining on columns of different types**: Spark may coerce, which is slow and surprising.
- **Assuming row order**: joins do not preserve it.
- **Using a left join to detect "missing" rows but forgetting to filter on null afterwards.**

## Performance tips

- Filter and select before joining: less data to shuffle.
- Broadcast the smaller side when it fits in memory: `F.broadcast(small_df)`.
- Keep join keys as simple, native, identically typed columns.
- Handle skew: one hot key can dominate a task.
- Inspect the plan with `explain()` to see which strategy Spark picked.

## Interview questions

1. What is the difference between an inner and a left join?
2. What happens to unmatched rows in a full outer join?
3. Can null join keys match each other?
4. Why can a join increase the row count?
5. How do you find rows in one table that have no match in another?

## Practice exercises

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

Joins recombine related datasets. Inner keeps matches, left and right keep one side entirely, full keeps everything. Choose the type by what should happen to unmatched rows, watch for row multiplication and null keys, and prepare the data before joining.

See also [Inner join: match orders with customers](../../cookbook.html#e-001) — to match orders with customers in an inner join.
