---
title: Checkpointing
summary: Store durable progress for streams and truncate long lineages for batch jobs.
minutes: 15
level: Advanced
tags: [spark, advanced, checkpointing, streaming, lineage, fault-tolerance]
---

## What is it?

A **checkpoint** is a durable snapshot. Spark uses the word in two related ways:

1. **Streaming checkpoint**: records source offsets, state and committed batches so a
   query can resume after a failure.
2. **Lineage checkpoint**: writes a DataFrame or RDD to reliable storage and cuts its
   dependency chain.

```python
query = df.writeStream.option("checkpointLocation", path).start()
df.checkpoint()
```

## Why do we need it?

Streams run for days. A restart must not reprocess everything or lose state. The
checkpoint is what makes exactly-once processing possible with a replayable source and
an idempotent sink.

Batch jobs can build enormous lineage graphs, especially in loops. Checkpointing
truncates the graph, which reduces planning time and prevents stack overflows.

## A simple real-world example

A streaming job aggregates payments per merchant. It runs for weeks. After a node
failure, it restarts and reads the checkpoint: the last Kafka offset, the aggregation
state, and the last committed batch. Processing continues with no lost or duplicated
results.

A separate nightly job runs 200 joins in a loop. After every 20 steps it checkpoints to
S3 to keep the plan manageable.

## How it works

```text
streaming checkpoint directory
  offsets/     source positions per batch
  commits/     batches that were durably written
  metadata     query id and configuration
  state/       aggregation and join state

batch checkpoint
  DataFrame ──▶ write to checkpoint dir ──▶ lineage cut
                 (reliable filesystem)
```

- Streaming: Spark writes offsets before processing and marks a batch committed after
  the sink succeeds. On restart it replays from the last uncommitted batch.
- The checkpoint is tied to a query. Changing the query logic may require a new
  checkpoint.
- Batch `checkpoint()` is **eager** by default for DataFrames: it runs a job immediately.
- `localCheckpoint()` stores data on executors (memory and disk) and does not survive
  executor loss. It is cheaper but not fault-tolerant.
- **Spark 4.3:** Local checkpoints add RDD-block checksum detection/repair for non-deterministic local checkpoints (`SPARK-58107`). Streaming in Real-Time Mode adds async progress tracking.

## PySpark syntax

```python
import tempfile

checkpoint_path = tempfile.mkdtemp()  # use durable storage in production

# streaming
df.writeStream.option("checkpointLocation", checkpoint_path)

# batch lineage checkpoint
spark.sparkContext.setCheckpointDir(checkpoint_path)
checked = df.checkpoint()
local = df.localCheckpoint()
```

## Commonly used code

```python
import os
import tempfile

tmp = tempfile.mkdtemp()
spark.sparkContext.setCheckpointDir(os.path.join(tmp, "batch-checkpoints"))

df = spark.range(0, 100)
long_chain = df
for _ in range(10):
    long_chain = long_chain.withColumn("id", long_chain["id"] + 1)

checked = long_chain.checkpoint()
print("is checkpointed:", checked.rdd.isCheckpointed())
print("count:", checked.count())

in_path = os.path.join(tmp, "in")
os.makedirs(in_path)
with open(os.path.join(in_path, "events.json"), "w") as f:
    f.write('{"id": 1}\n')

stream_ckpt = os.path.join(tmp, "stream-checkpoint")
stream = spark.readStream.schema("id INT").json(in_path)
query = (stream.writeStream
    .format("parquet")
    .option("path", os.path.join(tmp, "out"))
    .option("checkpointLocation", stream_ckpt)
    .trigger(availableNow=True)
    .start())
query.awaitTermination()
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 5 | Sets the reliable directory where checkpoints are written. |
| 12 | Materializes the DataFrame and cuts its lineage. |
| 13 | Confirms that the underlying RDD is checkpointed. |

## Sample input

```text
df: 100 rows, id 0..99
long_chain: 10 chained withColumn transformations
```

## Expected output

```output
is checkpointed: True
count: 100
```

## Common mistakes

- **Checkpoint on ephemeral disk**: a restart loses all progress.
- **Reusing a checkpoint after changing the query**: state may not match the new plan.
- **Sharing one checkpoint between two queries**: they corrupt each other.
- **Deleting the checkpoint while the query runs**: the query fails.
- **Confusing cache and checkpoint**: cache keeps lineage; checkpoint cuts it.
- **Calling `df.checkpoint()` without a checkpoint dir**: Spark raises an error.
- **Using `localCheckpoint` for fault tolerance**: it does not survive executor loss.

## Performance tips

- Use durable storage (HDFS, S3, a persistent volume) for streaming checkpoints.
- Give every streaming query its own checkpoint path.
- Clean old checkpoints only after the query is stopped.
- Checkpoint long lineage chains in iterative jobs.
- Watch checkpoint size for stateful streams; watermarks keep state bounded.

## Interview questions

1. What is stored in a streaming checkpoint?
2. How does a checkpoint enable exactly-once processing?
3. What is the difference between `checkpoint` and `localCheckpoint`?
4. Why does `cache` not truncate lineage?
5. When is it safe to delete a checkpoint?

## Practice exercises

```quiz
{
  "question": "Which statement about streaming checkpoints is true?",
  "options": ["They are optional", "They store offsets and state for recovery", "They replace the sink", "They only work with Kafka"],
  "answer": 1,
  "explanation": "The checkpoint records source progress, state and committed batches so the query resumes correctly."
}
```

```exercise
{
  "title": "Checkpoint a long chain",
  "prompt": "Set a checkpoint directory, build a chain of 5 withColumn calls, and checkpoint the result.",
  "starter": "spark.sparkContext.setCheckpointDir(...)\nchain = df\nfor ...\nchecked = chain...",
  "solution": "spark.sparkContext.setCheckpointDir(ckpt_dir)\nchain = df\nfor _ in range(5):\n    chain = chain.withColumn(\"id\", chain[\"id\"] + 1)\nchecked = chain.checkpoint()\nchecked.count()",
  "explanation": "checkpoint writes the result to reliable storage and cuts the five-step lineage."
}
```

## Summary

Checkpoints make long-running work recoverable. Streaming checkpoints hold offsets,
state and commits; batch checkpoints cut lineage. Use durable storage, one checkpoint
per query, and keep watermarks and cleanup in mind.

See also [Structured Streaming](structured-streaming.html) — for the streaming queries that checkpointing protects.
