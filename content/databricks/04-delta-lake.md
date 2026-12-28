# Module 4 — Delta Lake: how a table survives the real world

## Q21. What is a Delta table on disk?

A Delta table is Parquet data files plus a `_delta_log/` directory. The log holds JSON commits (add/remove file, schema, metadata) and periodic Parquet checkpoints.

```
_delta_log/
  000.json: add A, add B
  001.json: add C
  002.json: remove A, add D
  + checkpoint
```

A reader loads the last checkpoint and replays commits after it to obtain the exact file list for a version. It never reads every file in the folder.

## Q22. How does Delta give ACID on object storage?

The log commit is the single point of truth. Data files written before a failed commit are never referenced.

- **Atomicity**: a write becomes visible only when its log commit lands; a failure leaves unused files, not a half-written table.
- **Isolation**: writers use optimistic concurrency: read a version, check for conflicting commits at commit time, retry or fail. Readers see a consistent snapshot.
- **Durability**: data and log live in replicated cloud storage.

## Q23. How does time travel work, and how long does it last?

Old data files stay on disk after removal from the current version; the log still points to them.

```sql
DESCRIBE HISTORY sales.orders;
SELECT * FROM sales.orders VERSION AS OF 42;
SELECT * FROM sales.orders TIMESTAMP AS OF '2026-06-01';
RESTORE TABLE sales.orders TO VERSION AS OF 42;
```

Two defaults matter: log retention is **30 days**, and VACUUM keeps removed files for **7 days** before deleting them physically. Once VACUUM deletes a file, versions needing it cannot be read even if the log entry remains. Time travel is for recovery and audit, not a backup.

## Q24. Does UPDATE change a Parquet file in place?

No. Parquet files are immutable in Delta. An UPDATE writes a new file, or a deletion vector for small changes, and the log removes the old file from the current version. The cost is write amplification and small files, which OPTIMIZE addresses.

## Q25. Schema enforcement vs evolution

- Enforcement (default): writes with unknown columns or wrong types fail. Keep it strict in silver and gold, where tables are contracts.
- Evolution: explicitly allow new columns (`mergeSchema = true`, or Auto Loader schema modes). Old rows get NULL for the new column. Allow it in bronze, where sources change.

## Q26. Managed vs external table

- Managed: Unity Catalog owns files and lifecycle and can run automatic maintenance such as predictive optimization. Drop removes metadata and data.
- External: you supply the path. Drop removes metadata only; files remain.

Default to managed. Use external when another engine writes to the path or data must outlive the table.

## Q27. Write an upsert into a Delta table

```sql
MERGE INTO silver.orders t
USING updates s
  ON t.order_id = s.order_id
WHEN MATCHED AND s.updated_at > t.updated_at THEN UPDATE SET *
WHEN NOT MATCHED THEN INSERT *;
```

`ON` needs a unique business key. The `updated_at` guard stops stale updates. Duplicate source keys and non-prunable `ON` conditions are the usual failure modes.

## Q28. MERGE fails with "multiple source rows matched". Why?

Two source rows match the same target row, so Delta refuses to pick one. Deduplicate the source first:

```sql
SELECT * FROM raw_updates
QUALIFY ROW_NUMBER() OVER (
  PARTITION BY order_id ORDER BY updated_at DESC) = 1;
```

Use `ROW_NUMBER`, not `RANK`, and add a tie-breaker column so exactly one row survives per key. If ties are legitimate, aggregate before the merge.

## Q29. What are deletion vectors?

A deletion vector is a small marker stored beside a data file recording row positions to skip. Updates and deletes can modify rows without rewriting the whole file.

Trade-off: writes are much faster; reads check the marker. Storage keeps the marker until `OPTIMIZE` or `REORG TABLE ... APPLY (PURGE)` cleans it. Deletion vectors also enable row-level concurrency.

## Q30. Your MERGE is slow. What do you try?

Speed depends on how many target files MERGE scans and rewrites.

1. Prune target files with a filter on the cluster or partition column in `ON`.
2. Cluster the target on the merge key so matches co-locate.
3. Pass only changed source rows.
4. Check the plan for an unexpected broadcast or shuffle.

Prevent problems with regular OPTIMIZE or predictive optimization, and avoid touching thousands of files for a few rows.

## Q31. How do you make a load idempotent?

Running the job twice must leave the same table as running it once.

- MERGE on a business key: reruns update instead of duplicating.
- Overwrite a slice with `replaceWhere` (for example one date or region).
- Never blind-append in a retryable job.
- Test by running twice and comparing counts or checksums.

## Q32. What is the small file problem?

Many small writes or partitions leave thousands of tiny files. Spark spends more time opening files and listing metadata than reading data, and per-file min/max statistics work less well. Fix with `OPTIMIZE`, controlled partitioning, and predictive optimization on managed tables.

## Q33. OPTIMIZE vs VACUUM

| | OPTIMIZE | VACUUM |
|---|---|---|
| Does | Compacts small files into larger ones | Deletes files the table no longer references |
| Improves | Read speed | Storage cost |
| Changes data | No | No, but old versions stop working |
| Default | Incremental on clustered tables | Keeps 7 days of removed files |

OPTIMIZE is about layout and is safe for time travel. VACUUM deletes files and shortens time travel.

## Q34. Someone wants VACUUM with 0 hours retention to save storage. Your reply?

No. It can delete files a running reader or writer still needs, and it removes quick rollback. Show the actual storage cost, keep the 7-day default, and inspect the highest-churn tables first. If storage is really the problem, archive or drop old data deliberately.

## Q35. VACUUM FULL vs LITE

- FULL (default): lists every file in the table folder and compares with the live set in the log. Simple but slow on huge directories.
- LITE: reads the transaction log to find deletion candidates, so it is faster.
- LITE requires a successful VACUUM within the log retention window (30 days by default); otherwise the log may not list every candidate.

## Q36. What is predictive optimization?

Databricks runs OPTIMIZE, VACUUM, and ANALYZE automatically on serverless compute for Unity Catalog managed tables, chosen per table health. It does not run on external tables. Remove your own nightly maintenance jobs once it is enabled.

## Q37. Do you still run ANALYZE TABLE?

Yes, on external tables or when predictive optimization is off. ANALYZE collects column statistics (min/max, null counts, distinct counts) used for size estimates, join order, and broadcast decisions. Stale stats produce worse plans.

## Check yourself

1. Explain how Delta gets atomicity if writing ten Parquet files is not atomic.
2. A table has 30 days of history but a 10-day-old version cannot be read. What happened?
3. Why does MERGE fail on duplicate source keys, and how do you fix it?
4. When is it safe to reduce VACUUM retention below 7 days, and when not?
5. What is the difference between OPTIMIZE and VACUUM in one sentence each?

<details>
<summary>Answers</summary>
1. The log commit is the single atomic point, so data files from failed writes are never referenced.
2. VACUUM deleted the physical files that version needs (file retention defaults to 7 days).
3. Delta cannot choose which source row updates the target, so deduplicate first with ROW_NUMBER/QUALIFY.
4. Only when no reader or writer can need those files and you accept losing time travel; not as a casual cost saving.
5. OPTIMIZE compacts small files for read speed; VACUUM deletes unreferenced files and shortens history.
</details>
