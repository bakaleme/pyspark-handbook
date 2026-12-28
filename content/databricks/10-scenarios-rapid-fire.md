# Module 10 — Scenario round, rapid-fire, and the master cheat sheet

## Q85. A nightly job went from 40 minutes to 3 hours. Nobody changed the code.

1. Compare runs: input rows, files read, cluster size, start delay; find when it changed and what changed with it.
2. Open the slowest stage: skew, spill, or a join that lost broadcast after the table grew.
3. Check table health: small files, stale stats, lost partition pruning.
4. Fix the cause; alert on duration and input size.

## Q86. Bad data was written to gold at 9 AM. Dashboards are live.

1. Pause the job; `DESCRIBE HISTORY` to find the last good version.
2. `RESTORE TABLE ... TO VERSION AS OF n` to get dashboards right within minutes.
3. Fix the code, replay from silver, tell the business what was affected.
4. Prevent with validation, reconciliation, and a staging check before publish. Never use VACUUM for recovery; it deletes the history.

## Q87. Two jobs writing to one table fail with a concurrent modification error.

1. Delta's optimistic concurrency detected conflicting commits on the same files.
2. Make writes disjoint by date or region.
3. Enable row-level concurrency: deletion vectors + row tracking with liquid clustering.
4. If both must touch the same rows, sequence the jobs or stage both and run one MERGE.

## Q88. Files land every 5 minutes. Business wants data within the hour. Design it.

1. Cloud files → Auto Loader (`availableNow`) → Bronze → Silver (quality) → Gold job every 30 min.
2. A 30-minute scheduled pipeline meets a one-hour SLA for less than always-on streaming.
3. State the trade-off (freshness vs cost); ask if hourly freshness is a hard constraint.

## Q89. A partitioned table has 40,000 tiny partitions. What now?

1. Too many distinct partition values (e.g. `customer_id`) caused the small files.
2. Move to liquid clustering on common filter columns; validate counts and totals against the old table.
3. Switch readers. Prevent: choose layout for query patterns and watch file counts.

## Q90. Migrate 500 Hive metastore tables to Unity Catalog. Where do you start?

1. Inventory: owner, size, format, last read; drop or archive unused tables first.
2. Design catalogs, groups and external locations.
3. Move in waves by domain: `SYNC` external tables, deep clone managed ones.
4. Repoint jobs, compare counts, remove write access on old tables, then retire them.

## Q91. Default Spark shuffle partitions?

200; AQE merges small partitions at runtime (`spark.sql.shuffle.partitions`).

## Q92. Default file format for tables?

Delta; the data files inside are Parquet, with the log adding ACID.

## Q93. Shallow vs deep clone?

Shallow copies metadata and points at the source files; deep copies the data too.

## Q94. Python UDF vs built-in function?

Built-ins win: native, optimizable, Photon-compatible. A Python UDF serializes rows and blocks Catalyst; if you must, use a pandas UDF.

## Q95. ORDER BY vs SORT BY?

`ORDER BY` gives one global order (single partition); `SORT BY` sorts within each partition.

## Q96. What is a generated column?

A column Delta computes from other columns, e.g. a date from a timestamp, keeping logic consistent.

## Q97. How do you store a secret?

Secret scopes, read with `dbutils.secrets.get()`; never in code or notebooks.

## Q98. What is Lakehouse Federation?

Query external databases such as Snowflake or PostgreSQL from Databricks without copying data.

## Q99. Can Iceberg clients read Delta tables?

Yes, with Iceberg reads (UniForm): Delta writes Iceberg metadata beside the Delta log over the same Parquet files.

## Q100. DROP a managed table by mistake?

`UNDROP TABLE` restores it within 7 days.

## Pairs people mix up

| Pair | Difference |
|---|---|
| OPTIMIZE / VACUUM | OPTIMIZE compacts live files for read speed; VACUUM deletes dead files for storage |
| CDC / CDF | CDC captures changes from a source; CDF exposes row changes of a Delta table |
| Catalog / metastore | Catalog is the top of `catalog.schema.table`; metastore holds all catalogs in a region |
| Delta / streaming checkpoint | Delta checkpoint is a compacted log snapshot; streaming checkpoint stores offsets and state |
| Auto Loader / Lakeflow Connect | Auto Loader ingests files from cloud storage; Lakeflow Connect connects to apps and databases |

## Cheat sheet

| What | Value |
|---|---|
| VACUUM default retention | 7 days |
| Delta log retention | 30 days |
| Max liquid clustering keys | 4 |
| Columns with statistics by default | First 32 |
| Default shuffle partitions | 200 |
| Auto Loader schema inference sample | 50 GB or 1,000 files |

```sql
DESCRIBE HISTORY t;                                -- who changed what, and when
RESTORE TABLE t TO VERSION AS OF 42;               -- undo a bad write
ALTER TABLE t CLUSTER BY (a, b);                   -- set clustering keys
OPTIMIZE t;   VACUUM t;                            -- compact, then clean
MERGE INTO t USING s ON t.id = s.id ...            -- upsert
SELECT * FROM table_changes('t', 5);               -- row-level changes
GRANT SELECT ON SCHEMA prod.sales TO `team`;       -- inherits to tables
```

## Check yourself

1. Bad data landed in gold — how do you restore, and why not VACUUM?
2. Why schedule a 30-minute job instead of streaming for a one-hour SLA?
3. What restores a dropped managed table, and for how long?

<details><summary>Answers</summary>

1. `DESCRIBE HISTORY`, then `RESTORE TABLE ... TO VERSION AS OF n`; VACUUM deletes the history and files you need.
2. It meets the SLA for less cost; streaming is only needed for a tighter freshness requirement.
3. `UNDROP TABLE`, within 7 days.

</details>
