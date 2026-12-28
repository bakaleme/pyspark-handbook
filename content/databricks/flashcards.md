# Active-recall cards

Cover the answer, say it aloud, then check.

## Foundations

1. **What does the transaction log add to a data lake?**
   ACID, schema, versioning/time travel and efficient file listing.
2. **Which plane holds your VMs in classic compute?**
   The compute plane, in your own cloud account.
3. **Account vs workspace vs metastore?**
   Account = billing/users/workspaces; workspace = where a team works; metastore = Unity Catalog top container, one per region.
4. **Why jobs compute instead of all-purpose for scheduled ETL?**
   Lower DBU rate; starts for the run and stops after.
5. **What makes up a classic Databricks bill?**
   DBU rate × DBUs used + cloud VM + storage.
6. **When does Photon not help?**
   Python UDFs and very short queries.
7. **First query when the bill jumps?**
   `system.billing.usage` grouped by job, warehouse and tag.

## Spark execution

8. **Where do stage boundaries come from?**
   Shuffles.
9. **One task = ?**
   One partition on one core.
10. **Why is Spark lazy?**
    So Catalyst sees the whole query and pushes filters, prunes columns, reorders joins.
11. **Narrow vs wide?**
    Narrow keeps data in its partition; wide (groupBy/join/distinct) shuffles.
12. **repartition vs coalesce?**
    repartition = full shuffle, up or down, even sizes; coalesce = merge only, decrease only, can be uneven.
13. **Max task much higher than median means what?**
    Skew.
14. **What does spill mean?**
    A partition did not fit in memory and went to disk.

## Joins, skew, AQE

15. **When does broadcast hash join win?**
    When one side is small enough to copy to every executor.
16. **What does AQE use that the planner does not?**
    Real shuffle statistics gathered while the query runs.
17. **Three things AQE does?**
    Coalesce tiny partitions, split skewed partitions, switch sort-merge to broadcast.
18. **Skew fix ladder?**
    Confirm → junk keys → broadcast small side → AQE → salting last.
19. **When to cache?**
    Only when the same DataFrame is reused by several actions.
20. **Why does salting work?**
    Splits one hot key into N salted keys, spreading work; cost is replicating the small side.

## Delta Lake

21. **What is a Delta table on disk?**
    Parquet files plus `_delta_log` commits and checkpoints.
22. **How is a write atomic?**
    The log commit is the single visibility point; failed writers leave unreferenced files.
23. **Log retention vs file retention?**
    30 days for history entries; VACUUM removes unreferenced files after 7 days.
24. **Why is time travel not a backup?**
    VACUUM or dropping the table can remove files; a backup is an independent copy.
25. **What does UPDATE physically do?**
    Writes a new file or deletion vector; old file stays until VACUUM.
26. **Why did MERGE say multiple source rows matched?**
    Duplicate source keys; dedupe first with ROW_NUMBER/QUALIFY.
27. **How do you make a load idempotent?**
    MERGE on a business key, or replaceWhere on one slice; never blind append in a retryable job.
28. **OPTIMIZE vs VACUUM?**
    OPTIMIZE compacts small files (read speed); VACUUM deletes dead files (storage, shortens history).
29. **Why not VACUUM with 0 hours retention?**
    It can delete files running readers need and removes rollback.
30. **Predictive optimization runs on which tables?**
    Unity Catalog managed tables (not external).
31. **Why still ANALYZE?**
    Fresh column stats drive join order and broadcast decisions.

## Layout and medallion

32. **What replaces partitioning and ZORDER?**
    Liquid clustering.
33. **How does data skipping work?**
    Delta keeps per-file min/max statistics; overlapping ranges are skipped.
34. **How many clustering keys, and how many columns get stats?**
    Max 4 keys; first 32 columns by default.
35. **Job of bronze, silver, gold?**
    Bronze = evidence, silver = correct truth, gold = business answers.
36. **Why keep bronze?**
    Replay when rules change or bugs are found; audit trail.
37. **Count reconciliation equation?**
    bronze = silver + duplicates_removed + quarantined.
38. **Row count right but revenue wrong — first checks?**
    Compare sum per day, casts to NULL, duplicate keys in lookup joins.

## Ingestion and streaming

39. **What does Auto Loader track and where?**
    Seen files in a RocksDB store inside the checkpoint; schema in schemaLocation.
40. **Auto Loader `addNewColumns` behaviour?**
    Fails once when a new column appears, then works on restart with the evolved schema.
41. **What is `_rescued_data`?**
    JSON column of values that did not fit the schema; alert when not null.
42. **Exact-once equation?**
    Replayable source + checkpoint + transactional sink.
43. **What does a watermark do?**
    Bounds late data and lets old aggregation state be dropped.
44. **Why is `dropDuplicates` after `orderBy` buggy?**
    It does not guarantee keeping the first sorted row; use ROW_NUMBER + MERGE.
45. **Danger of deleting a streaming checkpoint?**
    Reprocesses from the start and duplicates into append sinks.

## Lakeflow and CDC

46. **What do you declare in a Lakeflow pipeline?**
    Target tables with their logic; the engine derives order, retries and incremental refresh.
47. **Streaming table vs materialized view?**
    Streaming table = append-only, row once; materialized view = any input, kept correct by incremental refresh.
48. **Expectation warn vs drop vs fail?**
    Warn keeps and records; drop removes and counts; fail stops the update for fatal rules.
49. **CDC vs CDF?**
    CDC = capturing changes from a source; CDF = Delta feature exposing row changes of a table.
50. **SCD1 vs SCD2?**
    SCD1 overwrites (no history); SCD2 closes the old row and opens a new one.
51. **Role of SEQUENCE BY in AUTO CDC?**
    Orders out-of-order events correctly; the column must be non-null.
52. **Why not BETWEEN in an SCD2 join?**
    It double-matches boundary timestamps; use `>=` start and `<` end (plus NULL for current).

## Governance, jobs, CI/CD

53. **Why permission denied with SELECT on the table?**
    Missing USE CATALOG / USE SCHEMA on the parent objects.
54. **Column mask vs row filter vs ABAC?**
    Hide a column value / hide rows / apply one policy at scale via governed tags.
55. **Storage credential vs external location?**
    Cloud identity vs path + allowed credential; users get the location, never keys.
56. **Repair run is safe only when?**
    Tasks are idempotent.
57. **What is a Declarative Automation Bundle?**
    YAML-defined jobs/pipelines/code in Git, deployed with the databricks CLI from CI.
58. **Fix after a UI edit was wiped by deploy?**
    Git as source of truth, remove prod edit rights, deploy as service principal with PR review.
59. **Three test levels before merge?**
    Unit on tiny DataFrames, integration on dev sample, idempotency by running twice.

## Coding round

60. **Dedupe latest row per key in SQL?**
    `QUALIFY ROW_NUMBER() OVER (PARTITION BY key ORDER BY ts DESC) = 1`.
61. **Why ROWS instead of default RANGE for running totals?**
    RANGE treats tied order values as one group; ROWS counts row by row.
62. **explode vs explode_outer?**
    explode drops rows with empty/null arrays; explode_outer keeps them with nulls.
