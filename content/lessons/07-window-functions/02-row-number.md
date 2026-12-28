---
title: row_number
summary: Number rows inside each group, one to N, with no ties.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, row-number]
---

## What is it?

`F.row_number()` assigns sequential numbers starting at 1 to rows inside a window, following the window's order. Every row gets a unique number, even when values tie; tied rows are ordered arbitrarily unless you add a tie-breaker.

## Example

A CRM wants the most recent order for each customer. Number each customer's orders from newest to oldest and keep number 1.

## How it works

```diagram
{"name": "partitions", "caption": "Within each partition, row_number walks the sorted rows and counts.", "alt": "Rows grouped by key, sorted, then numbered one to N inside each group"}
```

1. Spark shuffles rows by the partition key.
2. It sorts each partition by the window order.
3. It walks each partition and increments a counter.
4. The number is attached as a normal column.

Because the numbering is computed in a window, you cannot filter on it in the same expression: add the column, filter, then optionally drop it.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", 7, "2024-01-10"), ("O-2", 7, "2024-02-05"), ("O-3", 3, "2024-01-20")],
    ["order_id", "customer_id", "order_date"],
)
w = Window.partitionBy("customer_id").orderBy(F.col("order_date").desc())
result = (
    orders
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") == 1)
    .drop("rn")
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-7 | Creates three orders: two for customer 7. |
| 8 | Groups by customer and orders by date, newest first. |
| 9 | Starts the result expression. |
| 10 | Starts from orders. |
| 11 | Adds the row number per customer. |
| 12 | Keeps only the newest row per customer. |
| 13 | Removes the helper column. |
| 14 | Closes the expression. |
| 15 | Shows the result. |

Expected output:

```output
+--------+-----------+----------+
|order_id|customer_id|order_date|
+--------+-----------+----------+
|     O-2|          7|2024-02-05|
|     O-3|          3|2024-01-20|
+--------+-----------+----------+
```

## Common mistakes

- **Forgetting `orderBy`.** Numbers are assigned in an arbitrary order.
- **Assuming ties are stable.** Two rows with the same date can swap numbers; add a tie-breaker.
- **Filtering before numbering.** You lose the rows you wanted to rank.
- **Confusing it with `rank`.** `rank` repeats numbers on ties; `row_number` does not.

## Practice

```quiz
{
  "question": "Two employees have the same salary and you use row_number ordered by salary only. What happens?",
  "options": [
    "Both get the same number",
    "They get different numbers, in an unspecified order",
    "Spark raises an error",
    "The numbers start at 0"
  ],
  "answer": 1,
  "explanation": "row_number never repeats a number. Ties are broken arbitrarily unless you add a tie-breaker such as id."
}
```

```exercise
{
  "title": "Number orders per customer",
  "prompt": "Add rn that numbers each customer's orders from the highest amount to the lowest.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"customer_id\").orderBy(F.col(\"amount\").desc())\nresult = orders",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"customer_id\").orderBy(F.col(\"amount\").desc())\nresult = orders.withColumn(\"rn\", F.row_number().over(w))",
  "explanation": "partitionBy resets numbering per customer and orderBy decides who gets 1."
}
```

## Summary

`row_number` gives each row a unique number inside its window. It is the standard way to take top N rows or the newest row per key. Always provide an order and a tie-breaker, and filter after adding the column.

See also [row_number: number rows inside a group](../../cookbook.html#f-001) — to number rows inside each group.
