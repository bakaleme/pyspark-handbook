---
title: Null Handling
summary: Detect, replace, drop and combine missing values correctly.
minutes: 13
level: Beginner
tags: [pyspark, nulls, cleaning]
---

## What is it?

`null` means "missing or unknown"; it is not `0`, `""` or `"null"` text. Spark provides `isNull()` and `isNotNull()` to test, `fillna` to replace, `dropna` to remove rows, `coalesce` to take the first non-null, and `when` for custom rules.

## Example

A customer file has one row with no city. A report needs a city for every row: fill it, drop the row, or flag it; the code should make that business choice visible.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ isNull() →</span><span class="flow-box">true</span></div>
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ coalesce(city, "unknown") →</span><span class="flow-box flow-box-accent">"unknown"</span></div>
  <div class="flow-row"><span class="flow-box">city = null</span><span class="flow-arrow">→ city == "Lagos" →</span><span class="flow-box flow-box-accent">null (filtered out)</span></div>
  <figcaption>Test with isNull, replace with coalesce, and never compare with ==.</figcaption>
</figure>

- Comparisons with null produce null, which `filter` treats as false.
- `count(*)` counts rows; `count(col)` skips nulls. Aggregates ignore nulls, and `sum` of all nulls is null.
- `groupBy` puts null keys in their own group; joins do not match null keys to each other.

For `dropna`, `how="any"` (the default) drops a row when any examined column is null, `how="all"` only when all are null, and `subset=[...]` limits the check. Prefer `dropna(subset=[...])`: `how="any"` over a wide DataFrame silently drops a valid city because `status` is null.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Imports Spark functions. |
| 3-8 | Creates three sales rows; Bola has no city or amount, Chen has no status. |
| 9 | Counts rows surviving `how="any"`: only Ada, because Chen is dropped for a null `status`. |
| 10 | Counts rows surviving `how="all"` over city and amount: Bola alone is dropped. |
| 11 | Counts rows surviving `subset=["city"]`: the same two rows, by looking only at city. |
| 12 | Fills city with `"NotAvailable"`, then amount and status with a per-column dict. |
| 13 | Shows both fills on every row. |
| 14-19 | Builds the same defaults with `coalesce` instead of `fillna`. |
| 20 | Shows the `coalesce` result. |

Expected output:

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

- **Writing `F.col("city") == None`.** It returns null, never true; use `isNull()`.
- **Assuming `count()` counts values.** `count()` counts rows; `count(col)` skips nulls.
- **Expecting null join keys to match.** They do not: `null` is not equal to `null` in a join.
- **Calling `dropna()` with no arguments on a wide table.** The default `how="any"` silently deletes otherwise good rows; pass `subset=[...]`.

## Practice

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

Null means unknown. Test it with `isNull`, replace it with `fillna` or `coalesce`, and drop it deliberately: prefer `dropna(subset=[...])` over the default `how="any"`. Counts, averages and joins all treat nulls differently.

See also [Drop rows with any null](../../cookbook.html#c-001) — to drop rows that contain nulls.
