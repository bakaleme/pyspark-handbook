---
title: Date and Timestamp Functions
summary: Parse, format, add and compare dates and timestamps.
minutes: 14
level: Beginner
tags: [pyspark, dates, timestamps]
---

## What is it?

Spark has native functions for calendar values:

- `DateType`: a calendar day, such as `2024-01-15`.
- `TimestampType`: a day plus a time, such as `2024-01-15 10:30:00`.
- `TIME(p)` (Spark 4.3): a time of day with precision `p` up to nanoseconds (`p <= 9`), such as `12:34:56.123456789`.

```python
F.to_date("order_date")               # string -> date
F.date_add("order_date", 7)            # plus seven days
F.datediff("ship_date", "order_date")  # days between
F.date_format("order_date", "yyyy-MM")
```

## Why do we need it?

Dates arrive as strings far more often than as date types. You cannot reliably add days, compare across time zones, or sort non-ISO formats while they are text. Converting once to a real date type makes every later operation correct and lets Spark push date filters down to files.

## A simple real-world example

An orders table stores `order_date` and `ship_date` as `"2024-01-15"` strings. The team wants:

- the due date (order date + 7 days),
- the month label `2024-01`,
- the shipping delay in days.

Each is one date function once the strings are parsed.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">"2024-01-15" (string)</span><span class="flow-arrow">→ to_date →</span><span class="flow-box">2024-01-15 (date)</span></div>
  <div class="flow-row"><span class="flow-box">2024-01-15 (date)</span><span class="flow-arrow">→ date_add(7) →</span><span class="flow-box flow-box-accent">2024-01-22 (date)</span></div>
  <figcaption>Parse once, then use date arithmetic instead of string manipulation.</figcaption>
</figure>

1. `to_date` / `to_timestamp` parse text using a pattern (or ISO by default).
2. Arithmetic functions (`date_add`, `add_months`) return new date values.
3. Difference functions (`datediff`, `months_between`) return numbers.
4. Formatting functions turn dates back into strings.


Pattern letters matter: `yyyy` is the year, `MM` the month, `dd` the day, `HH` the hour, `mm` the minute and `ss` the second. `YYYY` means week-year and `DD` day-of-year, which are almost never what you want.

Timestamps are time-zone aware through the session setting `spark.sql.session.timeZone`.

Under Spark 4 ANSI mode (on by default), parsing dirty text with `to_date` / `to_timestamp` can fail the job on one bad row. For safe parsing on a dirty column, use `F.try_to_date(...)` / `F.try_to_timestamp(...)`: unparseable values become `NULL` instead of raising, so one bad row does not kill the pipeline. Keep the strict versions for data you have already validated.

Spark 4.3 datetime upgrades:

- Native `TIME(p)` type up to nanosecond precision (`p <= 9`), and `LOCALTIME()` returning the current local time in SQL — for example `SELECT TIME '12:34:56.123456789', LOCALTIME()`.
- Preview nanosecond-precision timestamps `TIMESTAMP_NTZ(p)` / `TIMESTAMP_LTZ(p)`, opt-in via `spark.sql.timestampNanosTypes.enabled=true` — for example `CAST('2024-01-15 10:30:00.123456789' AS TIMESTAMP_NTZ(9))` once the config is on. Leave this preview off unless your sources really carry nanosecond timestamps.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.to_date("order_date")                       # ISO text -> date
F.to_date("order_date", "dd/MM/yyyy")          # custom pattern
F.to_timestamp("created_at")                   # -> timestamp
F.try_to_date("order_date")                    # dirty text -> date or NULL (safe under ANSI mode)
F.try_to_date("order_date", "dd/MM/yyyy")      # same, with a custom pattern
F.try_to_timestamp("created_at")               # dirty text -> timestamp or NULL
F.current_date()                              # changes every run
F.current_timestamp()
F.date_add("order_date", 7)
F.date_add("order_date", -7)                   # idiom: seven days earlier, same as date_sub below
F.date_sub("order_date", 7)                    # seven days earlier
F.add_months("order_date", 1)
F.datediff(F.to_date("ship_date"), F.to_date("order_date"))
F.months_between(F.to_date("end_date"), F.to_date("start_date"))
F.date_format("order_date", "yyyy-MM")
F.year("order_date")
F.month("order_date")
F.dayofmonth("order_date")
F.trunc("order_date", "month")                 # first day of month
F.last_day("order_date")
```

Spark 4.3 datetime types are used from SQL (enable the preview first for nanosecond timestamps):

```sql
SELECT TIME '12:34:56.123456789' AS t, LOCALTIME() AS lt;
-- With spark.sql.timestampNanosTypes.enabled=true:
SELECT CAST('2024-01-15 10:30:00.123456789' AS TIMESTAMP_NTZ(9)) AS ts;
SELECT CAST('2024-01-15 10:30:00.123456789' AS TIMESTAMP_LTZ(9)) AS ts;
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
order_id | order_date | ship_date
O-1      | 2024-01-15 | 2024-01-20
O-2      | 2024-02-01 | 2024-02-11
```

## Expected output

```output
+----------+----------+----------+-------+-------------+
|order_date| ship_date|  due_date|  month|shipping_days|
+----------+----------+----------+-------+-------------+
|2024-01-15|2024-01-20|2024-01-22|2024-01|            5|
|2024-02-01|2024-02-11|2024-02-08|2024-02|           10|
+----------+----------+----------+-------+-------------+
```

## Common mistakes

- **Using the wrong pattern**: `MM` is month, `mm` is minute; `dd` is day of month, `DD` day of year.
- **Parsing non-ISO text without a pattern**: `"15/01/2024"` is null with the default parser. Pass `dd/MM/yyyy`.
- **Comparing a date with a timestamp**: a date is midnight, so `date = timestamp` often fails.
- **Forgetting time zones** for timestamps; use `F.to_utc_timestamp` or set the session time zone deliberately.
- **Sorting formatted dates as strings**: `"Jan 2024"` does not sort chronologically, while `yyyy-MM` does.
- **Using `current_date()` in tests**: output changes every day. Use a fixed literal.
- **Doing arithmetic on strings**: `"2024-01-15" + 7` fails. Parse first.
- **Letting one dirty date fail the job.** Under Spark 4 ANSI mode, `to_date` on bad text can raise. For dirty columns use `try_to_date` / `try_to_timestamp` so bad values become `NULL`, then check for nulls.
- **Expecting nanosecond timestamps to work by default.** `TIMESTAMP_NTZ(p)` / `TIMESTAMP_LTZ(p)` are a Spark 4.3 preview behind `spark.sql.timestampNanosTypes.enabled`; turn the config on deliberately, not by accident.

## Performance tips

- Parse text to date/time once, store the native type, and reuse it.
- Partition tables by date to enable partition pruning.
- Keep date filters on the native type so they can be pushed down.
- Use `date_trunc`/`trunc` for grouping by month instead of string formatting when possible.
- Date functions are native and cheap; avoid Python UDFs for them.

## Interview questions

1. What is the difference between `DateType` and `TimestampType`?
2. How do you parse `15/01/2024` into a date?
3. What does `datediff(end, start)` return?
4. How do you get the first day of the month for a date?
5. Why can time zones change your timestamp results?
6. How do `date_add(col, -7)` and `date_sub(col, 7)` compare, and when do you use `try_to_date` instead of `to_date`?
7. What do Spark 4.3 `TIME(p)`, `LOCALTIME()`, and `TIMESTAMP_NTZ(p)` add?

## Practice exercises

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

Parse text into date or timestamp types early (`try_to_date` / `try_to_timestamp` for dirty data under ANSI mode), then use arithmetic (`date_add(col, -7)` moves backwards just like `date_sub(col, 7)`), difference and formatting functions on the native values. Patterns are easy to get wrong, and time zones only matter for timestamps, so be explicit about both. Spark 4.3 adds `TIME(p)` / `LOCALTIME()` and preview nanosecond `TIMESTAMP_NTZ(p)` / `TIMESTAMP_LTZ(p)` for sources that need them.

See also [to_date: parse strings into dates](../../cookbook.html#g-001) — to parse date strings into real dates.
