---
title: Nested Data
summary: Work with structs, arrays of structs and maps without flattening everything.
minutes: 14
level: Intermediate
tags: [pyspark, nested-data, complex-types, higher-order]
---

## What is it?

Nested data means columns whose values are themselves structured:

- a **struct** inside a column: `customer: {city, customer_id}`
- an **array of structs**: `items: [{sku, price}, ...]`
- a **map**: `attributes: {"color": "red"}`

```python
F.col("customer.city")
F.transform("items", lambda x: x.price)
F.aggregate("items", F.lit(0.0), lambda acc, x: acc + x.price)
```

## Why do we need it?

Modern data is nested: JSON events, Parquet with embedded records, API responses. You can flatten it all with `explode`, but that multiplies rows and loses the original record shape. Often you only need one field, or a total per row. Higher-order functions let you compute inside the array while keeping one row per record.

## A simple real-world example

An orders dataset:

```text
order_id: O-1
customer: {city: "Lagos", customer_id: 7}
items:    [{sku: "apple", price: 2.0}, {sku: "pear", price: 3.5}]
```

Questions: which city? What are the prices? What is the order total?

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">items = [{sku: apple, price: 2.0}, {sku: pear, price: 3.5}]</span></div>
  <div class="flow-row"><span class="flow-box">transform(..., x -> x.price)</span><span class="flow-arrow">→</span><span class="flow-box">[2.0, 3.5]</span></div>
  <div class="flow-row"><span class="flow-box">aggregate(..., 0.0, acc + x.price)</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">5.5</span></div>
  <figcaption>Higher-order functions stay inside the row: no row explosion.</figcaption>
</figure>

1. Dot notation walks into struct fields.
2. Array indexing (`col("items")[0]`, 0-based) or `element_at` (1-based) picks elements.
3. Higher-order functions take a lambda over each element:
   - `transform` changes each element,
   - `filter` keeps some,
   - `exists` tests a condition,
   - `aggregate` folds the array into one value.
4. `explode` is still available when you really need one row per element.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.col("customer.city")                     # struct field
F.col("customer").getField("city")          # same thing
F.col("items")[0]                          # 0-based array index
F.element_at("items", 1)                   # 1-based
F.size("items")
F.transform("items", lambda x: x.price)    # map each element
F.filter("items", lambda x: x.price > 2)   # keep some elements
F.exists("items", lambda x: x.price > 2)   # boolean
F.aggregate("items", F.lit(0.0), lambda acc, x: acc + x.price)
F.flatten("nested_arrays")                 # one level
F.map_keys("attributes")
F.map_values("attributes")
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
order_id | customer                     | items
O-1      | {city: Lagos, customer_id: 7} | [{sku: apple, price: 2.0}, {sku: pear, price: 3.5}]
```

## Expected output

```output
+--------+-----+----------+-----+
|order_id| city|    prices|total|
+--------+-----+----------+-----+
|     O-1|Lagos|[2.0, 3.5]|  5.5|
+--------+-----+----------+-----+
```

## Common mistakes

- **Mixing indexes**: `col("items")[0]` is 0-based, `element_at("items", 1)` is 1-based. Both return the first element.
- **Accessing a struct field on an array**: `col("items.sku")` fails; use `transform` or explode.
- **Using `getItem` for structs**: `getField` is for struct fields, `getItem` for arrays and maps.
- **Dotted names that are literal**: a column actually named `a.b` needs backticks.
- **Expecting `flatten` to go deeper than one level**: it flattens one array-of-arrays level.
- **Exploding everything and losing the record**: prefer higher-order functions when you need a value per row.
- **Lambda mistakes**: `x.price` works on a struct element; `x[0]` works on array elements.

## Performance tips

- Spark prunes struct fields: select `customer.city`, not the whole customer, when reading columnar files.
- Higher-order functions avoid both row explosion and Python UDF overhead.
- Explode only when downstream operations need individual elements (for example, joining to a product table).
- Large arrays in a single row can create skewed tasks.
- Reuse a parsed nested column instead of parsing the same JSON repeatedly.

## Interview questions

1. What is the difference between a struct, an array and a map?
2. How do you access a nested field?
3. What is the difference between `getItem` and `getField`?
4. How do you sum an array without exploding it?
5. When would you explode nested data, and when not?

## Practice exercises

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

Nested data stays readable if you treat it as data with a shape: use dot access for structs, `transform`/`filter`/`aggregate` for arrays, and `explode` only when you truly need one row per element.

See also [Flatten nested JSON](../../cookbook.html#h-012) — to flatten nested JSON into typed rows.
