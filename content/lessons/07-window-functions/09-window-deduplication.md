---
title: Window-based Deduplication
summary: Choose which duplicate to keep, and prove the result is stable.
minutes: 12
level: Intermediate
tags: [pyspark, window-functions, deduplication]
---

## What is it?

Window-based deduplication keeps one row per key chosen by a rule. Define the duplicate key, order rows by your preference, number them with `row_number`, and keep row 1. Unlike `dropDuplicates`, the result is deterministic.

## Example

An events table has two rows with `event_id = 1`, one at 10:00 and a corrected copy at 10:05, plus one row for event 2. The cleaned table keeps two rows and keeps the 10:05 copy for event 1.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">key 1: 10:00, 10:05</span><span class="flow-arrow">→ order desc, rn →</span><span class="flow-box">10:05 = 1</span><span class="flow-arrow">→ keep →</span><span class="flow-box flow-box-accent">10:05</span></div>
  <div class="flow-row"><span class="flow-box">dropDuplicates</span><span class="flow-arrow">→</span><span class="flow-box">arbitrary copy</span></div>
  <figcaption>Same row count, different guarantee: the window rule is explainable and repeatable.</figcaption>
</figure>

1. Pick the duplicate key. Too narrow keeps real duplicates; too wide keeps junk.
2. Order by the preference rule, descending.
3. `row_number` marks the winner as 1.
4. Filter, drop the helper, and verify the key is unique afterwards.

If you use `rank` instead of `row_number`, all rows tied for the best position survive.

## Code

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

events = spark.createDataFrame(
    [(1, "click", "2024-01-01 10:00:00"), (1, "click", "2024-01-01 10:05:00"),
     (2, "view", "2024-01-01 11:00:00")],
    ["event_id", "event_type", "event_time"],
)
w = Window.partitionBy("event_id").orderBy(F.col("event_time").desc())
deduped = (
    events
    .withColumn("rn", F.row_number().over(w))
    .filter(F.col("rn") == 1)
    .drop("rn")
)
print("before:", events.count(), "after:", deduped.count())
deduped.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the Window class. |
| 2 | Imports Spark functions. |
| 4-8 | Creates three events, two with the same event_id. |
| 9 | Numbers each event_id group, newest first. |
| 10 | Starts the dedupe expression. |
| 11 | Starts from events. |
| 12 | Adds the row number. |
| 13 | Keeps the newest copy of each event. |
| 14 | Drops the helper. |
| 15 | Closes the expression. |
| 16 | Prints the row counts before and after. |
| 17 | Shows the cleaned rows. |

Expected output:

```output
before: 3 after: 2
+--------+----------+-------------------+
|event_id|event_type|         event_time|
+--------+----------+-------------------+
|       1|     click|2024-01-01 10:05:00|
|       2|      view|2024-01-01 11:00:00|
+--------+----------+-------------------+
```

## Common mistakes

- **Using `dropDuplicates` when the latest version matters.** It keeps an arbitrary row.
- **No tie-breaker.** Equal timestamps make the winner non-deterministic.
- **Skipping verification.** Check that the key is unique afterwards.
- **Deduplicating after aggregation.** The metrics already include duplicates.

## Practice

```quiz
{
  "question": "Why add a second order column such as id when deduplicating?",
  "options": [
    "To sort the output",
    "To break ties deterministically",
    "To make the window smaller",
    "It is required by Window.orderBy"
  ],
  "answer": 1,
  "explanation": "Equal timestamps would otherwise let row_number choose differently between runs. A unique tie-breaker makes the winner stable."
}
```

```exercise
{
  "title": "Keep the latest transaction",
  "prompt": "Transactions have txn_id, customer_id, amount and txn_time. Keep one row per txn_id, the one with the latest txn_time.",
  "starter": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"txn_id\").orderBy(F.col(\"txn_time\").desc())\nresult = transactions",
  "solution": "from pyspark.sql import Window\nfrom pyspark.sql import functions as F\n\nw = Window.partitionBy(\"txn_id\").orderBy(F.col(\"txn_time\").desc())\nresult = (\n    transactions\n    .withColumn(\"rn\", F.row_number().over(w))\n    .filter(F.col(\"rn\") == 1)\n    .drop(\"rn\")\n)",
  "explanation": "The key is txn_id, the rule is newest txn_time, and row_number 1 picks the winner."
}
```

## Summary

Window-based deduplication keeps a row chosen by a rule instead of an arbitrary one. Define the key, order by your preference with a tie-breaker, keep row 1, and verify uniqueness. Use the cheaper `dropDuplicates` only when any copy is acceptable.

See also [Deduplicate with a window](../../cookbook.html#f-010) — to deduplicate rows with a window function.
