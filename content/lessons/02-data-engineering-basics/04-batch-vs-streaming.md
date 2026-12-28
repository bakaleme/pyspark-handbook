---
title: Batch vs Streaming
summary: Tell bounded scheduled processing apart from continuous processing of never-ending data.
minutes: 12
level: Beginner
tags: [data-engineering, batch, streaming, latency]
---

## What is it?

**Batch processing** runs on a finite chunk of data, usually on a schedule. **Streaming** processes data continuously as it arrives, with no defined end.

## Example

A payment company runs a nightly batch job to reconcile transactions and statements, plus a streaming job that flags suspicious transactions within seconds.

## How it works

- Batch input is bounded (a file or a day of data), triggered by a schedule or manually, with minutes to hours of latency. Recovery means rerunning the job.
- Streaming input is unbounded (a topic or a folder), runs continuously, with seconds or less latency. Recovery relies on checkpoints and reprocessing.
- Structured Streaming treats a stream as an **unbounded table** and runs the same DataFrame operations in **micro-batches**.
- A streaming query goes `readStream` → transformations → `writeStream`.

```diagram
{"name": "etl-pipeline", "caption": "Both modes move data through the same stages; streaming just keeps the pipeline running.", "alt": "Batch and streaming data moving through a pipeline"}
```

## Code

The input is a folder receiving JSON files with `event_id` and `event_type` fields. Count arriving events by type and print each batch.

```python
events = spark.readStream.schema("event_id string, event_type string").json("data/events/")
counts = events.groupBy("event_type").count()
query = counts.writeStream.outputMode("complete").format("console").start()
query.awaitTermination()
```

| Line | What it does |
| --- | --- |
| 1 | Starts a streaming read of new JSON files with an explicit schema. |
| 2 | Groups the live data by event type and counts rows. |
| 3 | Starts the query, printing each result to the console in complete mode. |
| 4 | Blocks until the query stops (Ctrl+C or an error). |

Expected output:

```output
-------------------------------------------
Batch: 0
-------------------------------------------
+----------+-----+
|event_type|count|
+----------+-----+
|click     |    2|
|view      |    1|
+----------+-----+
```

## Common mistakes

- **Using streaming for a job that runs once**: batch is simpler and cheaper.
- **No checkpoint**: a streaming query cannot recover its progress.
- **Ignoring late data**: events arrive out of order; use watermarks when needed.
- **Forgetting output modes**: append, update and complete behave differently.

## Practice

```quiz
{
  "question": "Why does streaming need a checkpoint?",
  "options": ["To make the output pretty", "To remember progress and recover from failure", "To compress files", "To sort the data"],
  "answer": 1,
  "explanation": "A checkpoint stores the query progress and state so it can resume after a restart instead of losing or repeating data."
}
```

```exercise
{
  "title": "Batch equivalent of a stream count",
  "prompt": "Read the JSON files once in batch mode and count events by type.",
  "starter": "events = spark.read.json(\"data/events/\")\n# count by event_type",
  "solution": "events = spark.read.json(\"data/events/\")\ncounts = events.groupBy(\"event_type\").count()\ncounts.show()",
  "explanation": "Batch mode reads the files that exist right now. The aggregation is the same one a stream would run continuously."
}
```

## Summary

Batch processes bounded data on a schedule; streaming processes unbounded data as it arrives. Streaming buys latency at the cost of state, checkpoints and late-event handling, and Structured Streaming uses the same DataFrame API for both.

See also [Structured Streaming](../10-advanced-pyspark/structured-streaming.html) — for streaming processing on Spark.
