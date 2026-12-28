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

**Structured Streaming** treats a data stream as an unbounded table that grows over time. You write normal DataFrame transformations, and Spark runs them incrementally as new data arrives.

## Example

A payment service publishes events to Kafka. A streaming job reads them, keeps only failed payments, groups by merchant every minute, and writes the result to Parquet for a dashboard. The same code works on a stream of files in a data lake.

## How it works

```text
source (Kafka, files, rate)
        │
        ▼
  unbounded DataFrame ──▶ transformations ──▶ sink (files, Kafka, console)
        │                                          │
        └──────── checkpoint: progress + state ────┘
```

- The stream is a table that keeps growing; each micro-batch processes the new rows and updates the result.
- The **checkpoint** records source offsets and state, so a restart continues where it stopped.
- **Output modes** decide what is emitted: `append` (only new result rows), `update` (only rows that changed), `complete` (the whole result table every batch).
- **Triggers** decide when a batch runs: a fixed interval, `availableNow`, or continuous.
- Aggregations and joins keep state, which is stored in the checkpoint.
- Spark 4.3 Stateful Real-Time Mode uses `.trigger(realTime="5 minutes")`; the value is the checkpoint interval, not per-record latency. It supports streaming aggregations, `dropDuplicates` and Scala/Java `transformWithState` with roughly 100-150 ms P99 latency, uses pipelined shuffles, needs enough task slots for all concurrent stages, and does not support `append` mode.

## Code

The input is a small CSV folder with two events.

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

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile`. |
| 4-8 | Creates a temp directory, input and output paths, and makes the input folder. |
| 10-13 | Writes a small CSV file with a header and two events. |
| 15-20 | Creates a streaming DataFrame from the folder with an explicit schema. |
| 22-30 | Configures the sink: append mode, Parquet, output path, checkpoint, `availableNow` trigger, then starts. |
| 31 | Waits for the query to finish; with `availableNow` it ends by itself. |
| 33 | Reads the written Parquet back and prints it. |

Expected output:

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
- **Misreading `realTime="5 minutes"`**: that value is the checkpoint interval, not per-record latency, and `append` is not supported in real-time mode.

## Practice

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

Structured Streaming runs DataFrame logic on unbounded data. A source feeds a query, the checkpoint tracks progress and state, and the sink stores results. Choose the output mode and trigger for your latency and correctness needs, and always checkpoint.

See also [Checkpointing](checkpointing.html).
