# Module 7 — Lakeflow pipelines, CDC and SCD Type 2

## Q60. What are Lakeflow pipelines (earlier DLT)?

A declarative way to build ETL: you define tables, and Databricks works out order, retries, checkpoints and incremental refresh.

```python
from pyspark import pipelines as dp

@dp.table
@dp.expect_or_drop("valid_amount", "amount > 0")
def silver_orders():
    return spark.readStream.table("bronze_orders").selectExpr(
        "order_id", "cast(amount as double) amount")
```

In a notebook job you write the steps; in a pipeline you define target tables and their logic, and the engine builds the dependency graph and skips unaffected tables on refresh.

## Q61. Streaming table vs materialized view vs temporary view

| | Streaming table | Materialized view | Temporary view |
|---|---|---|---|
| Input | Append-only | Any table | Any table |
| Processing | Each row once | Kept correct; incrementally refreshed | Runs when used |
| Stored | Yes | Yes | No |
| Use | Bronze, silver ingestion | Gold joins and aggregates | Splitting logic |

A streaming table expects append-only input; sources with updates or deletes need a materialized view or a CDC flow.

## Q62. How do expectations work?

| Action | SQL | Bad row |
|---|---|---|
| Warn (default) | `EXPECT (amount > 0)` | Kept; metric recorded |
| Drop | `... ON VIOLATION DROP ROW` | Removed; count recorded |
| Fail | `... ON VIOLATION FAIL UPDATE` | Update stops; fix and rerun |

Warn to observe, drop for clearly invalid rows (and alert on the count), fail only when a violated rule makes the table useless, such as a null primary key. All three record metrics in the pipeline event log.

## Q63. Triggered vs continuous

- Triggered processes what is available, then stops and costs only the run.
- Continuous stays on for lower latency and never stops paying for compute.

Start with triggered; move to continuous only when latency justifies the cost.

## Q64. When would you not use a pipeline?

When work is not table-to-table: calling an API, training a model, or custom sinks with complex control flow. Use a Lakeflow Job there; pipelines fit declarative table transformations.

## Q65. An expectation suddenly drops 30% of rows. What do you do?

1. Find the rule and refresh in the pipeline event log.
2. Inspect sample failures in bronze; often a unit, format or enum value changed.
3. Decide with the data owner whether the data or the rule is wrong.
4. Fix, replay from bronze, and alert on drop percentage.

Dropping rows without counting them hides data loss.

## Q66. CDC vs Change Data Feed

- CDC is the pattern of capturing inserts, updates and deletes from a source system, such as Debezium.
- Change Data Feed is a Delta feature that exposes row-level changes to downstream readers.

```sql
ALTER TABLE silver.customers SET TBLPROPERTIES (delta.enableChangeDataFeed = true);
SELECT * FROM table_changes('silver.customers', 5);
```

`_change_type` values are insert, update_preimage, update_postimage and delete. A pipeline can consume CDC events into Delta, which then exposes CDF downstream.

## Q67. SCD Type 1 vs Type 2, with an example

Customer 101 moves from Pune to Bengaluru on 2 June.

| Type | customer_id | city | `__START_AT` | `__END_AT` |
|---|---|---|---|---|
| Type 1 | 101 | Bengaluru | — | — |
| Type 2 | 101 | Pune | 2026-01-10 | 2026-06-02 |
| Type 2 | 101 | Bengaluru | 2026-06-02 | NULL |

Type 1 overwrites and loses history; May sales would now appear to ship from Bengaluru. Type 2 closes the old row and opens a current row, so joins by order timestamp still resolve to Pune. Use Type 1 for corrections that apply everywhere, Type 2 when "where was the customer at the time?" matters.

## Q68. How do you build SCD2 with AUTO CDC?

```sql
CREATE OR REFRESH STREAMING TABLE dim_customer;

CREATE FLOW customer_cdc AS AUTO CDC INTO dim_customer
FROM STREAM(bronze_customer_cdc)
KEYS (customer_id)
APPLY AS DELETE WHEN op = 'DELETE'
SEQUENCE BY event_ts
COLUMNS * EXCEPT (op, event_ts)
STORED AS SCD TYPE 2;
```

- `KEYS` identifies the entity; `APPLY AS DELETE WHEN` maps deletes; `STORED AS SCD TYPE 2` keeps history rows.
- `SEQUENCE BY` orders out-of-order events, so event 6 arriving before 5 still ends in the right state. The sequence column must be non-null.

## Q69. How do you join a fact to an SCD2 dimension?

```sql
SELECT f.order_id, d.city
FROM fact_orders f JOIN dim_customer d
  ON f.customer_id = d.customer_id
 AND f.order_ts >= d.__START_AT
 AND (f.order_ts < d.__END_AT OR d.__END_AT IS NULL);
```

Each SCD2 row covers `[__START_AT, __END_AT)`, so an order exactly at a change timestamp matches only the new row; the null end handles the current row. `BETWEEN` includes both ends and double-matches orders at the change timestamp, duplicating revenue. Without CDC, `AUTO CDC FROM SNAPSHOT` derives changes from full snapshots.

## Check yourself

1. When do you use a materialized view instead of a streaming table?
2. What is the difference between a warning and a failing expectation?
3. The source team asks why 30% of rows vanished. What evidence do you show?
4. Why does SCD Type 2 matter for a sales report?
5. Why is `BETWEEN` wrong in an SCD2 join?

<details>
<summary>Answers</summary>

1. When input is not append-only, or you need refreshed joins and aggregates.
2. Warn keeps the row and records a metric; fail stops the update.
3. The expectation metric in the pipeline event log and sample failed rows from bronze.
4. Type 1 rewrites history so past sales move cities; Type 2 keeps the old row.
5. It includes both ends and matches two rows; use `>=` start, `<` end and `OR end IS NULL`.
</details>
