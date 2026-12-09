---
title: Window-based Deduplication
summary: Choose which duplicate to keep, and prove the result is stable.
minutes: 12
level: Intermediate
tags: [pyspark, window-functions, deduplication]
---

## What is it?

Deduplication with a window means: define what makes two rows "the same", order them, number them, and keep the best one.

```python
w = Window.partitionBy("event_id").orderBy(F.col("event_time").desc())
(df
 .withColumn("rn", F.row_number().over(w))
 .filter(F.col("rn") == 1)
 .drop("rn"))
```

Compare with the simpler tools from the fundamentals module:

- `distinct()`: identical whole rows only.
- `dropDuplicates(["key"])`: one row per key, but an arbitrary one.
- Window + `row_number`: one row per key, chosen by a rule.

## Why do we need it?

Repeated deliveries happen: a retried job, a duplicated event, a join that multiplied rows. If you keep an arbitrary copy, two runs can produce different results. A deterministic rule ("keep the newest by event_time, then the largest id") makes the pipeline idempotent and testable.

## A simple real-world example

An events table has two rows with `event_id = 1`, one written at 10:00 and a corrected copy at 10:05, plus one row for event 2. The cleaned table should have two rows, and event 1 should keep the 10:05 version.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">key 1: 10:00, 10:05</span><span class="flow-arrow">→ order desc, rn →</span><span class="flow-box">10:05 = 1</span><span class="flow-arrow">→ keep →</span><span class="flow-box flow-box-accent">10:05</span></div>
  <div class="flow-row"><span class="flow-box">dropDuplicates</span><span class="flow-arrow">→</span><span class="flow-box">arbitrary copy</span></div>
  <figcaption>Same row count, different guarantee: the window rule is explainable and repeatable.</figcaption>
</figure>

1. Pick the duplicate key. Too narrow keeps real duplicates; too wide keeps junk.
2. Order by the preference rule, descending.
3. `row_number` marks the winner as 1.
4. Filter, then drop the helper.
5. Verify: count before and after, and check the key is unique afterwards.


If you use `rank` instead of `row_number`, all rows tied for the best position survive. That can be useful ("keep every copy of the latest version") or dangerous (unexpected duplicates).

## PySpark syntax

```python
from pyspark.sql import Window
from pyspark.sql import functions as F

# Deterministic dedupe: newest first, id as tie-breaker
w = Window.partitionBy("event_id").orderBy(F.col("event_time").desc(), F.col("id").desc())

(df
 .withColumn("rn", F.row_number().over(w))
 .filter(F.col("rn") == 1)
 .drop("rn"))

# Whole-row dedupe
df.dropDuplicates()
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
event_id | event_type | event_time
1        | click      | 2024-01-01 10:00:00
1        | click      | 2024-01-01 10:05:00
2        | view       | 2024-01-01 11:00:00
```

## Expected output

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

- **Using `dropDuplicates` when the latest version matters**: it keeps an arbitrary row.
- **No tie-breaker**: equal timestamps make the winner non-deterministic.
- **Key too narrow**: two legitimate events with the same id are merged. Key too wide: duplicates remain.
- **Deduplicating after aggregation**: the metrics already include duplicates.
- **Not verifying**: always check `count(distinct key) == count(*)` afterwards.
- **Null keys**: all null keys are treated as one group by the partition. Decide what that means.
- **Assuming the result is ordered**: it is not.

## Performance tips

- Deduplicate as early as possible.
- Keep only the columns you need before the window.
- Compare with `dropDuplicates`: if any version is acceptable, it is cheaper.
- Skewed keys (one viral event) can make a single task slow.
- If duplicates come from a join, fix the join instead of cleaning afterwards.

## Interview questions

1. How do you deduplicate keeping the latest record?
2. What is the difference between `dropDuplicates` and a window dedupe?
3. How would you verify that a key is now unique?
4. What happens with `rank` instead of `row_number`?
5. How do null keys behave when partitioning?

## Practice exercises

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
