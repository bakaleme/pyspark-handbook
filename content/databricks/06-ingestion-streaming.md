# Module 6 — Ingestion and streaming

## Q49. What is Auto Loader?

Auto Loader is a Structured Streaming source (`cloudFiles`) that picks up only new files from cloud storage. It tracks seen files in a RocksDB store inside the checkpoint, so each file is processed once.

- `schemaLocation` holds the inferred schema and rescued columns.
- `checkpointLocation` holds offsets, seen-files state and stream progress; losing it means reprocessing.
- `trigger(availableNow=True)` processes what is new, then stops; useful for scheduled jobs.

```python
(spark.readStream.format("cloudFiles")
  .option("cloudFiles.format", "json")
  .option("cloudFiles.schemaLocation", "/Volumes/main/raw/_schema")
  .load("/Volumes/main/raw/orders")
  .writeStream
  .option("checkpointLocation", "/Volumes/main/raw/_chk")
  .trigger(availableNow=True)
  .toTable("bronze.orders"))
```

Listing the folder every micro-batch is slow on huge folders and can miss late files; Auto Loader keeps state and supports file notifications. Schema inference samples up to 50 GB or 1,000 files by default.

## Q50. Auto Loader vs COPY INTO

| | Auto Loader | COPY INTO |
|---|---|---|
| Style | Streaming source, Python or SQL | One-shot SQL command |
| Scale | Billions of files | Thousands of files |
| Schema drift | Evolves and rescues | Limited |
| Pick for | Growing or continuous feeds | Simple occasional loads |

COPY INTO tracks loaded files in a metadata table; Auto Loader tracks state in the checkpoint and supports schema evolution.

## Q51. How does Auto Loader handle a new column?

| Mode | On a new column |
|---|---|
| `addNewColumns` | Adds it; default without a supplied schema |
| `rescue` | Keeps rows; puts unexpected values in `_rescued_data` |
| `failOnNewColumns` | Stops the stream until the schema is fixed |
| `none` | Ignores new columns; default with a supplied schema |

With `addNewColumns` the current micro-batch fails once after recording the evolved schema in `schemaLocation`; a retry then uses the new schema. Choose by trust in the source: regulated feeds fail or rescue and alert, flexible landing zones add or rescue.

## Q52. Directory listing vs file events

- Listing (default) periodically lists the directory and compares against seen files. Simple, but slow on folders with very many files.
- File notification uses cloud storage file events. It needs event and permission setup, and Databricks recommends it for most workloads.

## Q53. What is `_rescued_data`?

A JSON column holding values that did not fit the schema: unknown columns, type or case mismatches, and the source file path. Alert whenever it is not null; unmonitored rescue is quiet data loss.

## Q54. How does a streaming query recover after a crash?

The checkpoint records offsets read and batches committed; sources are replayable and Delta sinks commit transactionally. If the driver dies after writing a batch but before recording progress, restart replays the same offsets. Replayable source + checkpoint + transactional sink gives exactly once; break one and you get at-least-once or data loss.

## Q55. What does a watermark do?

A watermark bounds how late data may arrive so Spark can drop old window state instead of keeping it forever.

```python
(events.withWatermark("event_time", "10 minutes")
  .groupBy(window("event_time", "5 minutes"), "store_id").count())
```

Data older than the watermark is treated as late and ignored. A tight watermark saves state but drops more late events; a loose one keeps more state.

## Q56. Which trigger do you choose?

- `availableNow` processes new data then stops; best for hourly or daily reads where cost matters.
- `processingTime` runs micro-batches on a fixed interval while the stream stays on.
- Real-time mode gives much lower latency for fraud or alerting use cases.

Streaming compute never stops, so when the business reads data hourly a scheduled `availableNow` job is cheaper and equally fresh.

## Q57. Output modes

- Append writes only new final rows; for event streams and tables that never update.
- Update emits rows changed in this batch; for upserts to a sink that supports them.
- Complete rewrites the full result each batch; only for small aggregates.

## Q58. How do you upsert from a stream?

`dropDuplicates` after `orderBy` does not guarantee keeping the latest row; the optimizer may keep any duplicate. Use `ROW_NUMBER()` over a window ordered by timestamp with a tie-breaker, keep rank 1, then `MERGE` in `foreachBatch` (or `merge` in a Lakeflow pipeline or `AUTO CDC`). Keep the target key unique.

## Q59. Can you delete the checkpoint to "fix" a stuck stream?

Not first: a new checkpoint has no memory of processed data, so the stream restarts from the beginning or configured start offset and an append sink gets duplicates. Read the error first (schema mismatch, bad state, permissions). If a reset is needed, set the start offset explicitly and make the sink idempotent.

## Check yourself

1. What does Auto Loader store in the checkpoint?
2. Why does `addNewColumns` fail once?
3. A stream died after writing a batch but before updating the checkpoint. What happens on restart?
4. What problem does a watermark solve, and what does a tight one cost?
5. The business reads data hourly. Why `availableNow`?

<details>
<summary>Answers</summary>

1. Seen files (RocksDB), offsets and stream state; losing it reprocesses from the start.
2. It saves the evolved schema, fails the current batch, and succeeds on retry.
3. The same offsets replay; a transactional Delta sink gives exactly once.
4. It bounds window state; a tight watermark drops more late events.
5. A scheduled run meets hourly freshness without paying for idle compute.
</details>
