---
title: Null Handling
summary: Detect, replace, drop and combine missing values correctly.
minutes: 13
level: Beginner
tags: [pyspark, nulls, cleaning]
---

## What is it?

`null` means "missing or unknown". It is not `0`, not `""` and not `"null"` text. Spark provides:

- `isNull()` / `isNotNull()` to test,
- `fillna` to replace,
- `dropna` to remove rows,
- `coalesce` to take the first non-null,
- `when` for custom rules.

```python
F.col("city").isNull()
customers.fillna({"city": "unknown"})
customers.dropna(subset=["city"])
F.coalesce("city", F.lit("n/a"))
```

## Why do we need it?

Real data has gaps: a missing city, an unknown amount, a failed parse. Nulls propagate: `null + 1` is null, `null = null` is null (not true), and most functions return null when given null. If you ignore them, counts and averages quietly change meaning. If you handle them explicitly, results are trustworthy.

## A simple real-world example

A customer file has one row with no city. A report needs a city for every row. Options:

- fill it with `"unknown"`,
- drop the row,
- keep it but flag it.

The choice is a business decision; the code should make it visible.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ isNull() →</span><span class="flow-box">true</span></div>
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ coalesce(city, "unknown") →</span><span class="flow-box flow-box-accent">"unknown"</span></div>
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ city == "Lagos" →</span><span class="flow-box flow-box-accent">null (filtered out)</span></div>
  <figcaption>Test with isNull, replace with coalesce, and never compare with ==.</figcaption>
</figure>

- Nulls are tracked per column in each row.
- Comparisons with null produce null, which `filter` treats as false.
- `count(*)` counts rows; `count(col)` skips nulls.
- `avg`, `sum`, `min`, `max` ignore nulls (and `sum` of all nulls is null).
- `groupBy` puts null keys in their own group.
- Joins do **not** match null keys to each other.

### Choosing what `dropna` looks at

`dropna` has three choices for which columns it examines:

| Call | Drops a row when |
| --- | --- |
| `df.na.drop(how="any")` (the default) | **Any** examined column is null |
| `df.na.drop(how="all")` | **All** examined columns are null |
| `df.na.drop(subset=["city"])` | A column in `subset` is null (default `how` is `"any"` over the subset) |

The danger is `how="any"` over the whole DataFrame. A row with a valid city but a null `status` is dropped, even though only the city mattered. That loss is silent: no error, just fewer rows. Prefer `subset=[...]` with only the columns the next step truly needs, and use `how="all"` when a row is worthless only if every key field is missing.

## PySpark syntax

```python
from pyspark.sql import functions as F

F.col("city").isNull()
F.col("city").isNotNull()

df.filter("city is not null")                 # SQL string form
df.na.drop()                                 # same as how="any" over all columns
df.na.drop(how="any")                         # drop if any column is null (risky on wide data)
df.na.drop(how="all")                         # drop only if every column is null
df.na.drop(how="all", subset=["city", "amount"])  # drop only if both city and amount are null
df.na.drop(subset=["city"])                   # only look at city (preferred)
df.na.drop(thresh=2)                          # keep rows with at least 2 non-null values

df.fillna("NotAvailable", subset=["outlet_size"])  # one value, only in outlet_size
df.na.fill({"amount": 0.0, "status": "unknown"})   # a different default per column
df.na.replace("N/A", "unknown", subset=["city"])

F.coalesce("city", F.lit("n/a"))
F.nullif("amount", 0)                         # turn 0 into null
F.when(F.col("city").isNull(), "missing").otherwise(F.col("city"))
```

## Commonly used code

```python
from pyspark.sql import functions as F

sales = spark.createDataFrame(
    [(1, "Ada", "Lagos", 10.0, "paid"),
     (2, "Bola", None, None, "new"),
     (3, "Chen", "Abuja", 20.0, None)],
    ["customer_id", "name", "city", "amount", "status"],
)
print(f"any keeps: {sales.na.drop(how='any').count()}")
print(f"all keeps: {sales.na.drop(how='all', subset=['city', 'amount']).count()}")
print(f"subset keeps: {sales.na.drop(subset=['city']).count()}")
filled = sales.fillna("NotAvailable", subset=["city"]).fillna({"amount": 0.0, "status": "unknown"})
filled.show()
result = sales.select(
    "customer_id",
    F.coalesce("city", F.lit("unknown")).alias("city"),
    F.coalesce("amount", F.lit(0.0)).alias("amount"),
    F.coalesce("status", F.lit("unknown")).alias("status"),
)
result.show()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-7 | Creates three sales rows; Bola has no city or amount, Chen has no status. |
| 8 | Counts rows surviving `how="any"`: only Ada, because Chen is dropped for a null `status`. |
| 9 | Counts rows surviving `how="all"` over city and amount: Bola alone is dropped. |
| 10 | Counts rows surviving `subset=["city"]`: the same two rows, by looking only at city. |
| 11 | Fills city with `"NotAvailable"`, then amount and status with a per-column dict. |
| 12 | Shows both fills on every row. |
| 13-18 | Builds the same defaults with `coalesce` instead of `fillna`. |
| 19 | Shows the `coalesce` result. |

## Sample input

```text
customer_id | name | city  | amount | status
1           | Ada  | Lagos | 10.0   | paid
2           | Bola | null  | null   | new
3           | Chen | Abuja | 20.0   | null
```

## Expected output

```output
any keeps: 1
all keeps: 2
subset keeps: 2
+-----------+----+------------+------+-------+
|customer_id|name|        city|amount| status|
+-----------+----+------------+------+-------+
|          1| Ada|       Lagos|  10.0|   paid|
|          2|Bola|NotAvailable|   0.0|    new|
|          3|Chen|       Abuja|  20.0|unknown|
+-----------+----+------------+------+-------+

+-----------+-------+------+-------+
|customer_id|   city|amount| status|
+-----------+-------+------+-------+
|          1|  Lagos|  10.0|   paid|
|          2|unknown|   0.0|    new|
|          3|  Abuja|  20.0|unknown|
+-----------+-------+------+-------+
```

## Common mistakes

- **Writing `F.col("city") == None`.** It returns null, never true. Use `isNull()`.
- **Using `fillna(0)` on every column.** Type-specific fills: `fillna` applies a value only to compatible columns, and a dict is clearer.
- **Assuming `count()` counts values.** `count()` counts rows; `count(col)` skips nulls.
- **Forgetting that `avg` ignores nulls.** The average is over known values only.
- **Expecting null join keys to match.** They do not: `null` is not equal to `null` in a join.
- **Treating the string `"null"` as null.** It is ordinary text; replace it explicitly.
- **Dropping rows too early.** You may lose data that could have been filled.
- **Calling `dropna()` with no arguments on a wide table.** The default is `how="any"`, so a null in one unrelated column (say `status`) silently deletes an otherwise good row. Pass `subset=[...]` naming only the columns you need.
- **Expecting `how="all"` to drop a row with one null.** It drops a row only when every examined column is null; keep it for junk rows, not for missing values.

## Performance tips

- Filter out unneeded nulls early to reduce later work.
- `coalesce` is native and cheaper than a chain of `when` conditions.
- Avoid `dropna()` on wide DataFrames with `how="any"`: it can remove almost everything.
- Use `isNull` on a partition column to skip files when possible.
- Null-heavy columns compress well in Parquet, but they still cost a scan: select only what you need.

## Interview questions

1. Why is `null = null` not true in Spark SQL?
2. What is the difference between `count(*)` and `count(column)`?
3. How does `avg` treat nulls?
4. Do null join keys match each other?
5. What is the difference between `fillna` and `coalesce`?
6. A row has a valid `city` but a null `status`. What do `dropna()`, `dropna(how="all")` and `dropna(subset=["city"])` each do to it, and which one should you prefer?

## Practice exercises

```quiz
{
  "question": "A clean row has a null status but a valid city. Which call keeps the row while still dropping rows with no city?",
  "options": ["df.na.drop()", "df.na.drop(how=\"all\")", "df.na.drop(subset=[\"city\"])", "df.na.drop(how=\"any\")"],
  "answer": 2,
  "explanation": "subset=[\"city\"] only examines city, so the null status is ignored. The default how=\"any\" would drop the row for the unrelated null, and how=\"all\" drops nothing here because the other columns are present."
}
```

```exercise
{
  "title": "Clean an orders table",
  "prompt": "Fill null amounts with 0 and replace a null status with \"unknown\".",
  "starter": "result = orders",
  "solution": "result = orders.fillna({\"amount\": 0.0, \"status\": \"unknown\"})",
  "explanation": "fillna takes a dict mapping column names to replacement values, so each column gets a type-appropriate default."
}
```

## Summary

Null means unknown. Test it with `isNull`, replace it with `fillna` (a value with `subset`, or a per-column dict) or `coalesce`, and drop it only deliberately: prefer `dropna(subset=[...])` over the default `how="any"`, which silently deletes rows for nulls in unrelated columns. Remember the asymmetries: counts, averages and joins all treat nulls differently from ordinary values.

See also [Drop rows with any null](../../cookbook.html#c-001) — to drop rows that contain nulls.
