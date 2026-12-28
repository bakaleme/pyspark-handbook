# Module 9 — The coding round, narrated

Work loop: restate the ask, state the approach, write SQL first then PySpark, check ties/nulls/duplicates, mention the shuffle.

## Sample table: `orders`

| order_id | store | order_date | amount | updated_at |
|---|---|---|---|---|
| 1 | A | 2026-12-01 | 100 | 10:00 |
| 1 | A | 2026-12-01 | 120 | 11:30 |
| 2 | A | 2026-12-02 | 80 | 09:00 |
| 3 | B | 2026-12-01 | 200 | 09:15 |
| 4 | B | 2026-12-03 | 50 | 12:00 |

## Q81. Keep only the latest version of each order — SQL

```sql
CREATE OR REPLACE TABLE clean AS
SELECT * FROM orders
QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC) = 1;
```

- `ROW_NUMBER` numbers newest-first; `QUALIFY` filters without a subquery. Result: 4 rows, order 1 keeps 120.
- Ties in `updated_at`: add a tie-breaker (load timestamp or file id) so the pick is reproducible.

## Q82. The same in PySpark

```python
from pyspark.sql import functions as F, Window as W

w = W.partitionBy('order_id').orderBy(F.col('updated_at').desc())
clean = (orders
         .withColumn('rn', F.row_number().over(w))
         .filter('rn = 1')
         .drop('rn'))
```

- `partitionBy` shuffles all rows for an order together; `orderBy` sorts inside it; filter rn = 1 and drop the helper.
- `row_number` = unique 1,2,3 (arbitrary on ties); `rank` = gaps (1,1,3); `dense_rank` = no gaps (1,1,2). Dedup needs one survivor, so `row_number`.

## Q83. Running revenue per store

```sql
SELECT store, order_date, amount,
  SUM(amount) OVER (
    PARTITION BY store ORDER BY order_date
    ROWS BETWEEN UNBOUNDED PRECEDING
         AND CURRENT ROW) AS running
FROM clean;
```

| store | date | running |
|---|---|---|
| A | 12-01 | 120 |
| A | 12-02 | 200 |
| B | 12-01 | 200 |
| B | 12-03 | 250 |

- Use `ROWS`; the default `RANGE` includes all same-date rows in the same step. Add a tie-breaker (`order_date, order_id`) when dates tie.

## Q84. Flatten a nested JSON array into rows

Input: `items` is an array of structs; order 9 has `[{sku: 'X', qty: 2}, {sku: 'Y', qty: 1}]`.

```python
# order 9 -> items: [{sku: 'X', qty: 2}, {sku: 'Y', qty: 1}]
flat = (df.withColumn('item', F.explode_outer('items'))
          .select('order_id', 'item.sku', 'item.qty'))   # 2 rows
```

- `explode` drops rows with empty/NULL arrays; `explode_outer` keeps them with NULL item fields.
- Ask: should orders with no items appear? SQL: `LATERAL VIEW EXPLODE(items)` or `EXPLODE_OUTER(items)`, with column aliases.

## Check yourself

1. SQL to keep the newest row per `order_id`?
2. Why `ROWS` instead of the default window frame for a running total?
3. When do you use `explode_outer`?

<details><summary>Answers</summary>

1. `QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY updated_at DESC) = 1`.
2. `RANGE` groups tied order values into one step; `ROWS` counts row by row.
3. When orders with empty or NULL arrays must stay in the output.

</details>
