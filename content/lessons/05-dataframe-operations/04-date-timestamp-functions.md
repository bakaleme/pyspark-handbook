---
title: Date and Timestamp Functions
summary: Parse, format, add and compare dates and timestamps.
minutes: 14
level: Beginner
tags: [pyspark, dates, timestamps]
---

## What is it?

Spark has native functions for calendar values. `DateType` is a calendar day such as `2024-01-15`, `TimestampType` adds a time such as `2024-01-15 10:30:00`, and Spark 4.3 adds `TIME(p)`, a time of day with nanosecond precision.

## Example

An orders table stores `order_date` and `ship_date` as strings. The team wants the due date (plus 7 days), the month label `2024-01`, and the shipping delay in days.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"2024-01-15" (string)</span><span class="flow-arrow">→ to_date →</span><span class="flow-box">2024-01-15 (date)</span></div>
  <div class="flow-row"><span class="flow-box">2024-01-15 (date)</span><span class="flow-arrow">→ date_add(7) →</span><span class="flow-box flow-box-accent">2024-01-22 (date)</span></div>
  <figcaption>Parse once, then use date arithmetic instead of string manipulation.</figcaption>
</figure>

1. `to_date` and `to_timestamp` parse text using a pattern, or ISO by default.
2. Arithmetic functions such as `date_add` and `add_months` return new date values.
3. Difference functions such as `datediff` and `months_between` return numbers.
4. Formatting functions turn dates back into strings.

Pattern letters matter: `yyyy` is year, `MM` month, `dd` day, `HH` hour, `mm` minute and `ss` second; `YYYY` is week-year and `DD` day-of-year. Timestamps use the session time-zone setting `spark.sql.session.timeZone`.

Under Spark 4 ANSI mode, `to_date` or `to_timestamp` on dirty text can fail the job on one bad row. Use `F.try_to_date(...)` and `F.try_to_timestamp(...)` there, so unparseable values become `NULL`. Spark 4.3 also adds `LOCALTIME()` and preview nanosecond timestamps, opt-in via `spark.sql.timestampNanosTypes.enabled=true`.

## Code

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [("O-1", "2024-01-15", "2024-01-20"), ("O-2", "2024-02-01", "2024-02-11")],
    ["order_id", "order_date", "ship_date"],
)
result = orders.select(
    F.to_date("order_date").alias("order_date"),
    F.to_date("ship_date").alias("ship_date"),
    F.date_add(F.to_date("order_date"), 7).alias("due_date"),
    F.date_format(F.to_date("order_date"), "yyyy-MM").alias("month"),
    F.datediff(F.to_date("ship_date"), F.to_date("order_date")).alias("shipping_days"),
)
result.show()
```

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-6 | Creates two orders with dates as strings. |
| 7 | Starts the projection. |
| 8 | Parses `order_date` and keeps it as a date. |
| 9 | Parses `ship_date`. |
| 10 | Adds seven days to the order date. |
| 11 | Formats the order date as year-month text. |
| 12 | Computes shipping delay as ship minus order. |
| 13 | Closes the projection. |
| 14 | Shows the result. |

Expected output:

```output
+----------+----------+----------+-------+-------------+
|order_date| ship_date|  due_date|  month|shipping_days|
+----------+----------+----------+-------+-------------+
|2024-01-15|2024-01-20|2024-01-22|2024-01|            5|
|2024-02-01|2024-02-11|2024-02-08|2024-02|           10|
+----------+----------+----------+-------+-------------+
```

## Common mistakes

- **Using the wrong pattern.** `MM` is month and `mm` is minute; `dd` is day of month and `DD` is day of year.
- **Parsing non-ISO text without a pattern.** `"15/01/2024"` becomes null with the default parser; pass `dd/MM/yyyy`.
- **Doing arithmetic on strings.** `"2024-01-15" + 7` fails; parse first.
- **Letting one dirty date fail the job.** Under ANSI mode use `try_to_date` or `try_to_timestamp` so bad values become `NULL`.

## Practice

```quiz
{
  "question": "What is datediff('2024-03-01', '2024-02-01') for date values?",
  "options": ["28", "29", "30", "31"],
  "answer": 1,
  "explanation": "2024 is a leap year, so February has 29 days. datediff(end, start) returns end minus start."
}
```

```exercise
{
  "title": "Parse and add 30 days",
  "prompt": "Parse \"15/01/2024\" with the pattern dd/MM/yyyy and add 30 days. Name the result due.",
  "starter": "from pyspark.sql import functions as F\n\nresult = spark.range(1).select(",
  "solution": "from pyspark.sql import functions as F\n\nresult = spark.range(1).select(\n    F.date_add(F.to_date(F.lit(\"15/01/2024\"), \"dd/MM/yyyy\"), 30).alias(\"due\"),\n)\nresult.show()",
  "explanation": "to_date uses the day-first pattern; date_add then adds calendar days. The result is 2024-02-14."
}
```

## Summary

Parse text into date or timestamp types early, using `try_to_date` and `try_to_timestamp` for dirty data, then use date arithmetic, differences and formatting on native values. Watch pattern letters and session time zone.

See also [to_date: parse strings into dates](../../cookbook.html#g-001) — to parse date strings into real dates.
