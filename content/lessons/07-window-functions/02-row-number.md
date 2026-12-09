---
title: row_number
summary: Number rows inside each group, one to N, with no ties.
minutes: 11
level: Intermediate
tags: [pyspark, window-functions, row-number]
---

## What is it?

`F.row_number()` assigns sequential numbers starting at 1 to rows inside a window, following the window's order:

```python
w = Window.partitionBy("customer_id").orderBy(F.col("order_date").desc())
df.withColumn("rn", F.row_number().over(w))
```

Every row gets a unique number, even when values tie. Which tied row gets which number is not guaranteed unless you add a tie-breaker to the order.

## Why do we need it?

`row_number` is the workhorse for three patterns:

- **Top N per group**: number by a metric, keep numbers ≤ N.
- **Deduplication**: number by a timestamp, keep number 1.
- **Sequential ids**: give each row a stable position inside a group.

Unlike `rank`, it never returns the same number twice, so it gives exactly N rows for top N.

## A simple real-world example

A CRM wants the most recent order for each customer. Number each customer's orders from newest to oldest and keep number 1. One row per customer, no duplicates.

## How it works

```diagram
{"name": "partitions", "caption": "Within each partition, row_number walks the sorted rows and counts.", "alt": "Rows grouped by key, sorted, then numbered one to N inside each group"}
```

1. Spark shuffles rows by the partition key.
2. It sorts each partition by the window order.
3. It walks each partition and increments a counter.
4. The number is attached as a normal column.


Because the numbering is computed in a window, you cannot filter on it in the same expression: add the column, filter, then optionally drop it.

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

w = Window.partitionBy("customer_id").orderBy(F.col("order_date").desc())
df.withColumn("rn", F.row_number().over(w))

# Keep the newest row per customer
(df
 .withColumn("rn", F.row_number().over(w))
 .filter(F.col("rn") == 1)
 .drop("rn"))

# Global numbering (no partition)
w_global = Window.orderBy(F.col("salary").desc())
df.withColumn("position", F.row_number().over(w_global))
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
order_id | customer_id | order_date
O-1      | 7           | 2024-01-10
O-2      | 7           | 2024-02-05
O-3      | 3           | 2024-01-20
```

## Expected output

```output
+--------+-----------+----------+
|order_id|customer_id|order_date|
+--------+-----------+----------+
|     O-2|          7|2024-02-05|
|     O-3|          3|2024-01-20|
+--------+-----------+----------+
```

## Common mistakes

- **Forgetting `orderBy`**: numbers are assigned in an arbitrary order.
- **Assuming ties are stable**: two rows with the same date can swap numbers between runs. Add `order_id` as a tie-breaker.
- **Filtering before numbering**: you lose the rows you wanted to rank.
- **Trying to filter on `row_number` in the same select**: wrap it with `withColumn` first.
- **Confusing it with `rank`**: `rank` repeats numbers on ties; `row_number` does not.
- **Forgetting `partitionBy`**: you number globally instead of per group.

## Performance tips

- The window needs a shuffle and a sort: filter before applying it.
- Reuse one window spec for several functions.
- For large groups, top-N with `row_number` sorts the whole partition. There is no shortcut unless the data is already ordered.
- Skewed partition keys create slow tasks; check the Spark UI.
- If you only need "one arbitrary row per key", `dropDuplicates` is cheaper than a window.

## Interview questions

1. What is the difference between `row_number`, `rank` and `dense_rank`?
2. How do you keep the latest row per key?
3. Why can `row_number` give different results between runs on ties?
4. How do you get the top 3 rows per group?
5. Why must you add the row number as a column before filtering?

## Practice exercises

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
