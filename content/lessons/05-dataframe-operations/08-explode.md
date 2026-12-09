---
title: explode
summary: Turn one row with an array into many rows, one per element.
minutes: 12
level: Beginner
tags: [pyspark, arrays, explode, normalization]
---

## What is it?

`explode` is a generator function. Given an array or map column, it produces one row per element:

```python
df.select(F.explode("items").alias("item"))
```

One row `["apple", "pear"]` becomes two rows: `apple` and `pear`.

Variants:

- `explode_outer`: keeps an empty or null array as one row with `null`.
- `posexplode`: also returns the position of each element.

## Why do we need it?

Nested data is compact but hard to aggregate and join. "Revenue per item" needs one row per item. Exploding is the standard way to **normalize** arrays before `groupBy`, joins or writes to a flat table.

## A simple real-world example

An order row contains a list of items. The warehouse system needs one row per item so each can be picked and joined to a product catalog.

## How it works

```diagram
{"name": "partitions", "caption": "explode runs inside each partition: one input row becomes several output rows.", "alt": "Each partition expands array elements into rows independently"}
```

1. For every input row, Spark iterates over the array.
2. It emits one output row per element.
3. Other selected columns are repeated for each element.
4. An empty or null array produces **no rows** with `explode`, and one null row with `explode_outer`.


For maps, `explode` yields two columns: key and value.

Careful: two `explode` calls in the same `select` produce a cartesian product of their elements.

## PySpark syntax

```python
from pyspark.sql import functions as F

df.select(F.explode("items").alias("item"))
df.select(F.explode_outer("items").alias("item"))
df.select("order_id", F.posexplode("items").alias("pos", "item"))
df.select(F.explode("attributes").alias("key", "value"))   # map
```

## Commonly used code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", ["apple", "pear"]), ("O-2", [])],
    ["order_id", "items"],
)
exploded = orders.select("order_id", F.explode("items").alias("item"))
exploded.show()
orders.select("order_id", F.explode_outer("items").alias("item")).show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two orders: one with two items, one with an empty list. |
| 7 | Explodes items and keeps the order id. |
| 8 | Prints the result: two rows, no row for O-2. |
| 9 | Explodes with the outer variant and prints it: O-2 survives with a null item. |

## Sample input

```text
order_id | items
O-1      | ["apple", "pear"]
O-2      | []
```

## Expected output

```output
exploded:
+--------+-----+
|order_id| item|
+--------+-----+
|     O-1|apple|
|     O-1| pear|
+--------+-----+

explode_outer:
+--------+-----+
|order_id| item|
+--------+-----+
|     O-1|apple|
|     O-1| pear|
|     O-2| null|
+--------+-----+
```

## Common mistakes

- **Expecting empty arrays to survive `explode`.** They vanish. Use `explode_outer`.
- **Exploding two arrays in one `select`.** You get every combination, not pairs. Explode one, or use `arrays_zip` first.
- **Exploding before filtering.** Row count grows fast; filter and prune first.
- **Losing the original row identity.** Keep the id column so you can trace rows back.
- **Using `withColumn("items", F.explode("items"))`** and wondering where the array went: the column is replaced by the element.
- **Exploding a map and aliasing only one name.** A map yields key and value columns.

## Performance tips

- Explode multiplies rows: a 1000-element array becomes 1000 rows per input row.
- If you only need a count, use `size`, not explode plus `count`.
- Filter and select before exploding.
- Watch for data skew: one row with a huge array becomes one huge task. Consider splitting it.
- Aggregate after exploding, not before, when the aggregate is per element.

## Interview questions

1. What is the difference between `explode` and `explode_outer`?
2. What does `posexplode` add?
3. How do you explode a map?
4. What happens when you explode two columns in one select?
5. How would you compute revenue per item from an array of items?

## Practice exercises

```quiz
{
  "question": "What does explode produce for a row whose array is empty?",
  "options": ["One row with null", "No rows", "An error", "One row with an empty array"],
  "answer": 1,
  "explanation": "explode drops empty and null arrays. explode_outer keeps one row with null instead."
}
```

```exercise
{
  "title": "One row per tag",
  "prompt": "An events DataFrame has event_id and a tags array. Produce one row per tag, keeping event_id.",
  "starter": "from pyspark.sql import functions as F\n\nresult = events",
  "solution": "from pyspark.sql import functions as F\n\nresult = events.select(\"event_id\", F.explode(\"tags\").alias(\"tag\"))",
  "explanation": "explode expands each tags array into one row per tag; the event_id is repeated for every element."
}
```

## Summary

`explode` flattens arrays and maps into rows. Use `explode_outer` to keep empty inputs and `posexplode` to keep positions. It multiplies row counts, so filter first and explode only what you need.

See also [explode: one row per array element](../../cookbook.html#h-001) — to turn each array element into its own row.
