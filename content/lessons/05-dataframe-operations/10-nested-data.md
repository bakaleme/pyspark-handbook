---
title: Nested Data
summary: Work with structs, arrays of structs and maps without flattening everything.
minutes: 14
level: Intermediate
tags: [pyspark, nested-data, complex-types, higher-order]
---

## What is it?

Nested data means columns whose values are themselves structured: a **struct** inside a column such as `customer: {city, customer_id}`, an **array of structs** such as `items: [{sku, price}, ...]`, or a **map** such as `attributes: {"color": "red"}`. Modern data is nested in JSON events, Parquet records and API responses.

## Example

An orders dataset has `order_id: O-1`, `customer: {city: "Lagos", customer_id: 7}`, and `items: [{sku: "apple", price: 2.0}, {sku: "pear", price: 3.5}]`. You want the city, the list of prices, and the order total.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">items = [{sku: apple, price: 2.0}, {sku: pear, price: 3.5}]</span></div>
  <div class="flow-row"><span class="flow-box">transform(..., x -> x.price)</span><span class="flow-arrow">→</span><span class="flow-box">[2.0, 3.5]</span></div>
  <div class="flow-row"><span class="flow-box">aggregate(..., 0.0, acc + x.price)</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">5.5</span></div>
  <figcaption>Higher-order functions stay inside the row: no row explosion.</figcaption>
</figure>

1. Dot notation walks into struct fields.
2. Array indexing (`col("items")[0]`, 0-based) or `element_at` (1-based) picks elements.
3. Higher-order functions take a lambda over each element: `transform` changes each element, `filter` keeps some, `exists` tests a condition, and `aggregate` folds the array into one value.
4. `explode` is still available when you really need one row per element, but it multiplies rows and loses the original record shape.

## Code

```python
from pyspark.sql import Row
from pyspark.sql import functions as F

orders = spark.createDataFrame([
    Row(order_id="O-1", customer=Row(city="Lagos", customer_id=7),
        items=[Row(sku="apple", price=2.0), Row(sku="pear", price=3.5)]),
])
result = orders.select(
    "order_id",
    F.col("customer.city").alias("city"),
    F.transform("items", lambda x: x.price).alias("prices"),
    F.aggregate("items", F.lit(0.0), lambda acc, x: acc + x.price).alias("total"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports `Row`, used to build nested records. |
| 2 | Imports Spark functions. |
| 4-7 | Creates one order with a nested customer and a list of item structs. |
| 5 | Sets the order id and a customer struct with named fields. |
| 6 | Adds an array of item structs with sku and price. |
| 8 | Starts the projection. |
| 9 | Keeps the order id. |
| 10 | Reads the city from the customer struct. |
| 11 | Maps the items array to just their prices. |
| 12 | Folds the prices into a total, starting at 0.0. |
| 13 | Closes the projection. |
| 14 | Shows the result: still one row. |

Expected output:

```output
+--------+-----+----------+-----+
|order_id| city|    prices|total|
+--------+-----+----------+-----+
|     O-1|Lagos|[2.0, 3.5]|  5.5|
+--------+-----+----------+-----+
```

## Common mistakes

- **Mixing indexes.** `col("items")[0]` is 0-based and `element_at("items", 1)` is 1-based; both return the first element.
- **Accessing a struct field on an array.** `col("items.sku")` fails; use `transform` or explode.
- **Using `getItem` for structs.** `getField` is for struct fields; `getItem` is for arrays and maps.
- **Expecting `flatten` to go deeper than one level.** It flattens one array-of-arrays level.

## Practice

```quiz
{
  "question": "items = [{price: 2.0}, {price: 3.5}]. What does F.col(\"items\")[1] return?",
  "options": ["The first struct", "The second struct", "The price 2.0", "An error"],
  "answer": 1,
  "explanation": "Column indexing is 0-based, so [1] is the second element. element_at(\"items\", 1) would return the first."
}
```

```exercise
{
  "title": "Total a prices array",
  "prompt": "Given a prices array column, return its size and its sum using aggregate.",
  "starter": "from pyspark.sql import functions as F\n\nresult = orders.select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = orders.select(\n    F.size(\"prices\").alias(\"n_prices\"),\n    F.aggregate(\"prices\", F.lit(0.0), lambda acc, x: acc + x).alias(\"total\"),\n)",
  "explanation": "size counts the elements. aggregate folds the array: it starts at 0.0 and adds each element x to the accumulator."
}
```

## Summary

Nested data stays readable if you treat it as data with a shape: use dot access for structs, `transform`, `filter` and `aggregate` for arrays, and `explode` only when you truly need one row per element.

See also [Flatten nested JSON](../../cookbook.html#h-012) — to flatten nested JSON into typed rows.
