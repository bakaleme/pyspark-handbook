---
title: Structured Streaming
summary: Process unbounded data with the same DataFrame API, a sink, and a checkpoint.
minutes: 18
level: Advanced
tags: [spark, advanced, streaming, structured-streaming, kafka, checkpoint]
video: structured-streaming
videoCaption: "A stream is an endless table of new rows arr…"
chapters:
  - { time: 0, label: "A stream is an endless table of new rows arr…" }
  - { time: 4, label: "Structured Streaming runs it as small, repea…" }
  - { time: 9, label: "Each batch reads new rows, updates the resul…" }
  - { time: 13, label: "The checkpoint records the offsets read and…" }
  - { time: 17, label: "Now the worker crashes after reading batch 3…" }
  - { time: 24, label: "On restart it reads the checkpoint and repla…" }
  - { time: 29, label: "The retry commits once, so the result stays…" }
  - { time: 33, label: "Replayable source + checkpoint + transaction…" }
  - { time: 39, label: "Small batches, saved progress, exactly-once…" }
---

## What is it?

**Structured Streaming** treats a data stream as an unbounded table that grows over
time. You write normal DataFrame transformations, and Spark runs them incrementally as
new data arrives.

```python
stream = spark.readStream.format("rate").load()
query = stream.writeStream.format("console").start()
```

The query keeps running until you stop it.

## Why do we need it?

Batch jobs process data after it lands. Many use cases need results sooner: fraud
alerts, live dashboards, event pipelines, continuous ingestion.

Structured Streaming gives you:

- The same API as batch.
- Exactly-once processing with a checkpoint and a replayable source.
- Automatic recovery from failures.
- Windowing, joins and aggregations on streams.

## A simple real-world example

A payment service publishes events to Kafka. A streaming job reads them, keeps only
failed payments, groups by merchant every minute, and writes the result to Parquet for a
dashboard.

The same code would work on a stream of files in a data lake.

## How it works

```text
source (Kafka, files, rate)
        │
        ▼
  unbounded DataFrame ──▶ transformations ──▶ sink (files, Kafka, console)
        │                                          │
        └──────── checkpoint: progress + state ────┘
```

- The stream is a table that keeps growing.
- Each micro-batch processes the new rows and updates the result.
- The **checkpoint** records source offsets and state, so a restart continues where it
  stopped.
- **Output modes** decide what is emitted:
  - `append` - only new result rows.
  - `update` - only rows that changed.
  - `complete` - the whole result table every batch.
- **Triggers** decide when a batch runs: a fixed interval, `availableNow`, or continuous.
- Aggregations and joins keep state, which is stored in the checkpoint.

**Spark 4.3 Stateful Real-Time Mode** (GA in 4.3):

- Trigger it with `.trigger(realTime="5 minutes")`. The value is the **checkpoint
  interval**, not the per-record latency.
- 4.3 supports stateful operations in this mode: streaming aggregations,
  `dropDuplicates`, and Scala/Java `transformWithState`, at roughly 100–150 ms P99
  end-to-end latency on representative benchmarks.
- It works through concurrent stage scheduling and **pipelined shuffles**
  (`StreamingShuffleManager` / `PipelinedShuffleDependency`): consumer stages read data
  while producer stages are still running, instead of waiting at a shuffle barrier.
- Operational warning: the cluster needs enough task slots for all concurrent stages
  (source plus shuffle partitions). Spark 4.3 fails fast if slots are insufficient,
  rather than hanging. Note `append` mode is not supported in real-time mode — use
  `update`.

## PySpark syntax

```python
stream = spark.readStream.schema(schema).csv(path)

query = (
    stream.writeStream
        .outputMode("append")
        .format("parquet")
        .option("path", out_path)
        .option("checkpointLocation", checkpoint)
        .trigger(processingTime="10 seconds")
        .start()
)

query.awaitTermination()
query.stop()
```

Kafka source:

```python
kafka = (
    spark.readStream.format("kafka")
        .option("kafka.bootstrap.servers", "localhost:9092")
        .option("subscribe", "events")
        .load()
)
```

The Kafka connector package must be on the classpath, for example
`org.apache.spark:spark-sql-kafka-0-10_2.13:4.3.0`.

Spark 4.3 Stateful Real-Time Mode (the interval is the checkpoint interval):

```python
query = (
    aggregated.writeStream
        .outputMode("update")  # append is not supported in real-time mode
        .format("console")
        .option("checkpointLocation", checkpoint)
        .trigger(realTime="5 minutes")
        .start()
)
```

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
in_path = os.path.join(tmp, "in")
out_path = os.path.join(tmp, "out")
checkpoint = os.path.join(tmp, "checkpoint")
os.makedirs(in_path)

with open(os.path.join(in_path, "events.csv"), "w") as f:
    f.write("id,event_type,event_time\n")
    f.write("1,view,2024-01-15 10:00:00\n")
    f.write("2,buy,2024-01-15 10:01:00\n")

stream = (
    spark.readStream
        .schema("id INT, event_type STRING, event_time TIMESTAMP")
        .option("header", True)
        .csv(in_path)
)

query = (
    stream.writeStream
        .outputMode("append")
        .format("parquet")
        .option("path", out_path)
        .option("checkpointLocation", checkpoint)
        .trigger(availableNow=True)
        .start()
)
query.awaitTermination()

spark.read.parquet(out_path).show()
```

## Line-by-line explanation

Lines refer to the "Commonly used code" block above.

| Line | What it does |
| --- | --- |
| 1–8 | Imports, creates a temp directory, and makes the input folder. |
| 10–13 | Writes a small CSV file with a header and two events. |
| 15–20 | Creates a streaming DataFrame from files, with an explicit schema. |
| 22–30 | Configures the sink: append mode, Parquet, output path, checkpoint, `availableNow` trigger, then starts. |
| 31 | Waits for the query to finish; with `availableNow` it ends by itself. |
| 33 | Reads the written Parquet back and prints it. |

## Sample input

```text
events.csv
id,event_type,event_time
1,view,2024-01-15 10:00:00
2,buy,2024-01-15 10:01:00
```

## Expected output

```output
+---+----------+-------------------+
| id|event_type|         event_time|
+---+----------+-------------------+
|  1|      view|2024-01-15 10:00:00|
|  2|       buy|2024-01-15 10:01:00|
+---+----------+-------------------+
```

## Common mistakes

- **No `checkpointLocation`**: the query fails or cannot recover.
- **Reusing a checkpoint after changing the query**: delete it and start fresh.
- **Using `append` with an aggregation and no watermark**: Spark rejects it.
- **Forgetting `awaitTermination` or `stop`**: the query runs forever.
- **Two queries sharing one checkpoint**: they interfere.
- **Assuming a console sink is production-ready**: use a durable sink.
- **Ignoring late data**: watermarks and output modes decide what is dropped.
- **Misreading `realTime="5 minutes"`**: that value is the checkpoint interval, not
  per-record latency. Real-time latency comes from pipelined shuffles.
- **Too few task slots for real-time mode**: concurrent stages (source + shuffle
  partitions) need slots; Spark 4.3 fails fast instead of hanging when they are missing.
- **Using `append` in real-time mode**: not supported — use `update`.

## Performance tips

- Choose a trigger interval that matches the data rate.
- Use watermarks to bound state for aggregations.
- Keep the state small: fewer keys, shorter windows.
- Use `foreachBatch` for idempotent upserts to a table.
- Monitor `numInputRows`, batch duration and state size in the query progress.
- Compact the output files of long-running file sinks.
- In Stateful Real-Time Mode, size the cluster for concurrent stages: pipelined
  shuffles let consumers read while producers run, so total task slots must cover
  source plus shuffle partitions — Spark 4.3 fails fast if they do not.

## Interview questions

1. What does the checkpoint store, and why is it required?
2. Explain the three output modes.
3. When can `append` mode be used with an aggregation?
4. How does Structured Streaming achieve exactly-once semantics?
5. What is the difference between `processingTime` and `availableNow` triggers?
6. What does `.trigger(realTime="5 minutes")` mean in Spark 4.3? The value is the
   checkpoint interval. Stateful Real-Time Mode (GA in 4.3) supports streaming
   aggregations, `dropDuplicates` and `transformWithState` at ~100–150 ms P99 latency
   on representative benchmarks, using pipelined shuffles
   (`StreamingShuffleManager` / `PipelinedShuffleDependency`) instead of micro-batch
   shuffle barriers. The cluster needs enough task slots for all concurrent stages;
   Spark 4.3 fails fast if it does not have them.

## Practice exercises

```quiz
{
  "question": "Which option lets a streaming query resume after a restart?",
  "options": ["outputMode", "checkpointLocation", "format", "trigger"],
  "answer": 1,
  "explanation": "The checkpoint stores offsets, state and commit information so the query continues where it stopped."
}
```

```exercise
{
  "title": "Count event types",
  "prompt": "From the events stream, group by event_type and count, writing to the console in complete mode.",
  "starter": "counts = stream.groupBy(...).count()\nquery = counts.writeStream...",
  "solution": "counts = stream.groupBy(\"event_type\").count()\nquery = (counts.writeStream\n    .outputMode(\"complete\")\n    .format(\"console\")\n    .option(\"checkpointLocation\", checkpoint)\n    .start())\nquery.awaitTermination()",
  "explanation": "Complete mode emits the whole result table each batch, which is allowed for aggregations without a watermark."
}
```

## Summary

Structured Streaming runs DataFrame logic on unbounded data. A source feeds a query,
the checkpoint tracks progress and state, and the sink stores results. Choose the output
mode and trigger for your latency and correctness needs, and always checkpoint.

See also [Checkpointing](checkpointing.html) — for storing streaming progress safely.
