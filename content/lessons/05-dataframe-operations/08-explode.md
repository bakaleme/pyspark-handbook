---
title: explode
summary: Turn one row with an array into many rows, one per element.
minutes: 12
level: Beginner
tags: [pyspark, arrays, explode, normalization]
---

## What is it?

`explode` is a generator function: given an array or map column, it produces one row per element. One row `["apple", "pear"]` becomes two rows, `apple` and `pear`. `explode_outer` keeps an empty or null array as one row with `null`, and `posexplode` also returns the position of each element.

## Example

An order row contains a list of items. The warehouse system needs one row per item so each can be picked and joined to a product catalog.

## How it works

```diagram
{"name": "partitions", "caption": "explode runs inside each partition: one input row becomes several output rows.", "alt": "Each partition expands array elements into rows independently"}
```

Nested data is compact but hard to aggregate and join; "revenue per item" needs one row per item. Exploding is the standard way to normalize arrays before `groupBy`, joins or writes to a flat table.

1. For every input row, Spark iterates over the array.
2. It emits one output row per element.
3. Other selected columns are repeated for each element.
4. An empty or null array produces no rows with `explode`, and one null row with `explode_outer`.

For maps, `explode` yields two columns: key and value. Two `explode` calls in the same `select` produce a cartesian product of their elements.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two orders: one with two items, one with an empty list. |
| 7 | Explodes items and keeps the order id. |
| 8 | Prints the result: two rows, no row for O-2. |
| 9 | Explodes with the outer variant and prints it: O-2 survives with a null item. |

Expected output:

```output
+--------+-----+
|order_id| item|
+--------+-----+
|     O-1|apple|
|     O-1| pear|
+--------+-----+

+--------+-----+
|order_id| item|
+--------+-----+
|     O-1|apple|
|     O-1| pear|
|     O-2| null|
+--------+-----+
```

## Common mistakes

- **Expecting empty arrays to survive `explode`.** They vanish; use `explode_outer`.
- **Exploding two arrays in one `select`.** You get every combination, not pairs; explode one, or use `arrays_zip` first.
- **Exploding before filtering.** Row counts grow fast; filter and prune first.
- **Losing the original row identity.** Keep the id column so you can trace rows back.

## Practice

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

`explode` flattens arrays and maps into rows. Use `explode_outer` to keep empty inputs and `posexplode` to keep positions; it multiplies row counts, so filter first and explode only what you need.

See also [explode: one row per array element](../../cookbook.html#h-001) — to turn each array element into its own row.
