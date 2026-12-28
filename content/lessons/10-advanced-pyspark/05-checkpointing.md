---
title: Checkpointing
summary: Store durable progress for streams and truncate long lineages for batch jobs.
minutes: 15
level: Advanced
tags: [spark, advanced, checkpointing, streaming, lineage, fault-tolerance]
---

## What is it?

A **checkpoint** is a durable snapshot. Spark uses the word in two ways: a **streaming checkpoint** records source offsets, state and committed batches so a query can resume after a failure; a **lineage checkpoint** writes a DataFrame or RDD to reliable storage and cuts its dependency chain.

## Example

A streaming job aggregates payments per merchant and runs for weeks. After a node failure it restarts and reads the checkpoint: the last Kafka offset, the aggregation state, and the last committed batch. Processing continues with no lost or duplicated results. A nightly job with 200 joins in a loop also checkpoints every 20 steps to keep the plan manageable.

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

- Streaming: Spark writes offsets before processing and marks a batch committed after the sink succeeds. On restart it replays from the last uncommitted batch.
- The checkpoint is tied to a query; changing the query logic may require a new checkpoint.
- Batch `checkpoint()` is **eager** by default for DataFrames: it runs a job immediately.
- `localCheckpoint()` stores data on executors (memory and disk) and does not survive executor loss; it is cheaper but not fault-tolerant.
- Spark 4.3 adds RDD-block checksum detection and repair for non-deterministic local checkpoints (`SPARK-58107`), and async progress tracking for streaming real-time mode.

## Code

The input is a 100-row DataFrame with a 10-step transformation chain and a small JSON event file.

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

| Line | What it does |
| --- | --- |
| 1-2 | Imports `os` and `tempfile`. |
| 4-5 | Creates a temporary directory and sets it as the checkpoint directory. |
| 7-10 | Builds a DataFrame and chains 10 `withColumn` transformations. |
| 12 | Materializes the DataFrame and cuts its lineage. |
| 13 | Confirms that the underlying RDD is checkpointed. |
| 14 | Runs an action and prints the row count. |
| 16-19 | Writes a small JSON file for the streaming example. |
| 21-29 | Starts a streaming query with a `checkpointLocation` and waits for it to finish. |

Expected output:

```output
is checkpointed: True
count: 100
```

## Common mistakes

- **Checkpoint on ephemeral disk**: a restart loses all progress.
- **Reusing a checkpoint after changing the query**: state may not match the new plan.
- **Sharing one checkpoint between two queries**: they corrupt each other.
- **Using `localCheckpoint` for fault tolerance**: it does not survive executor loss.

## Practice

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

Checkpoints make long-running work recoverable. Streaming checkpoints hold offsets, state and commits; batch checkpoints cut lineage. Use durable storage, one checkpoint per query, and keep watermarks and cleanup in mind.

See also [Structured Streaming](structured-streaming.html).
