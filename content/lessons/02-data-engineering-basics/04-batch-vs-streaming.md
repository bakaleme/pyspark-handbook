---
title: Batch vs Streaming
summary: Tell bounded scheduled processing apart from continuous processing of never-ending data.
minutes: 12
level: Beginner
tags: [data-engineering, batch, streaming, latency]
---

## What is it?

**Batch processing** runs on a finite chunk of data, usually on a schedule: every hour,
every night. **Streaming** processes data continuously as it arrives, with no defined end.

```text
batch:    [ fixed chunk ] → process → done
streaming: → → → → → → → → → → process forever
```

## Why do we need it?

The right choice depends on how quickly someone needs the answer. Payroll can wait until
tomorrow. Fraud detection, alerts and live dashboards cannot. Batch is simpler and cheaper;
streaming is faster but needs more care around ordering, late data and failures.

## A simple real-world example

A payment company does both:

- a nightly batch job reconciles all transactions and produces statements,
- a streaming job watches each transaction and flags suspicious ones within seconds.

## How it works

| Aspect | Batch | Streaming |
| --- | --- | --- |
| Input | bounded (a file, a day of data) | unbounded (a topic, a folder) |
| Trigger | schedule or manual | continuous |
| Latency | minutes to hours | seconds or less |
| Recovery | rerun the job | checkpoints and reprocessing |
| Typical use | reports, ML training | alerts, live metrics |

```diagram
{"name": "etl-pipeline", "caption": "Both modes move data through the same stages; streaming just keeps the pipeline running.", "alt": "Batch and streaming data moving through a pipeline"}
```

Spark Structured Streaming treats a stream as an **unbounded table** and runs the same
DataFrame operations in **micro-batches**. You write a streaming query with
`readStream` → transformations → `writeStream`.

## PySpark syntax

```python
# Batch
df = spark.read.parquet("data/orders/")
df.groupBy("status").count().show()

# Streaming
events = spark.readStream.schema("event_id string, event_type string").json("data/events/")
query = events.groupBy("event_type").count().writeStream.format("console").start()
```

## Commonly used code

```python
events = spark.readStream.schema("event_id string, event_type string").json("data/events/")
counts = events.groupBy("event_type").count()
query = counts.writeStream.outputMode("complete").format("console").start()
query.awaitTermination()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Starts a streaming read of new JSON files with an explicit schema. |
| 2 | Groups the live data by event type and counts rows. |
| 3 | Starts the query, printing each result to the console in complete mode. |
| 4 | Blocks until the query stops (Ctrl+C or an error). |

## Sample input

```text
new files arriving in data/events/:
{"event_id": "e1", "event_type": "click"}
{"event_id": "e2", "event_type": "view"}
{"event_id": "e3", "event_type": "click"}
```

## Expected output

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
- **Running streaming locally without reading the output**: console mode is for
  development, not production.

## Performance tips

- Tune the micro-batch interval for latency versus throughput.
- Use watermarks to bound state for aggregations.
- Checkpoint to durable storage, never a local temp folder.
- Keep the streaming transform simple; heavy joins belong in a curated table.
- Batch large historical loads; stream only what needs low latency.

## Interview questions

1. What is the difference between bounded and unbounded data?
2. What is a micro-batch?
3. Why does a streaming aggregation need a watermark?
4. What are the three output modes in Structured Streaming?
5. When would you choose batch over streaming?

## Practice exercises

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

Batch processes bounded data on a schedule; streaming processes unbounded data as it
arrives. Streaming buys latency at the cost of complexity around state, checkpoints and late
events. Structured Streaming lets you express both with the same DataFrame API.

See also [Structured Streaming](../10-advanced-pyspark/structured-streaming.html) — for streaming processing on Spark.
