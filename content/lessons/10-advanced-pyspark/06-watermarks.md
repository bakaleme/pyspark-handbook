---
title: Watermarks
summary: Bound how late data can be, keep streaming state finite and decide what gets dropped.
minutes: 15
level: Advanced
tags: [spark, advanced, streaming, watermark, event-time, state]
video: watermarks-late-data
videoCaption: "Structured Streaming groups events into time…"
chapters:
  - { time: 0, label: "Structured Streaming groups events into time…" }
  - { time: 5, label: "Each event lands in the window for its event…" }
  - { time: 10, label: "max_event_time advances as newer events arrive" }
  - { time: 16, label: "watermark = max event time minus 10 minutes" }
  - { time: 21, label: "A late event at 10:09 is still at or after t…" }
  - { time: 25, label: "It crosses the gate and updates the 10:05-10…" }
  - { time: 28, label: "An event at 10:01 is behind the watermark" }
  - { time: 32, label: "It is dropped, and the old window's state is…" }
  - { time: 37, label: "Only windows the watermark has not passed ke…" }
  - { time: 42, label: "Late, but not too late" }
---

## What is it?

A **watermark** is a moving threshold based on event time: `watermark = max event time seen so far - allowed delay`. Rows and state older than the watermark are considered too late and are dropped or cleaned up.

## Example

Sensors send readings with an `event_time`, and network delays mean a reading from 10:05 may arrive at 10:12. With a 10-minute watermark, a reading up to 10 minutes late still updates its window, state for windows older than the watermark is freed, and in append mode a window is emitted after the watermark passes its end.

## How it works

```text
event time    10:00   10:05   10:10   10:15   10:20
                       ▲
max seen ──────────────┘
watermark (delay 10m) ──────────▲
                              10:15

events before 10:15 are dropped from state in append mode
```

- Event time comes from the data; processing time is when Spark sees it.
- The watermark follows the maximum event time, not the clock.
- In `append` mode, a window is output once the watermark passes its end.
- In `update` mode, results are emitted as they change; state is still cleaned.
- In `complete` mode, the whole result is kept; the watermark does not bound the output.
- Stream-stream joins maintain a watermark on each side, and `dropDuplicatesWithinWatermark` deduplicates with bounded state.
- Spark 4.3 adds incremental state cleanup for streaming `dropDuplicates` and a watermark restart correctness fix (`SPARK-59315`).

## Code

The input is a CSV folder with three events at different event times.

```python
import os
import tempfile
from pyspark.sql import functions as F

tmp = tempfile.mkdtemp()
in_path = os.path.join(tmp, "in")
checkpoint = os.path.join(tmp, "checkpoint")
os.makedirs(in_path)

with open(os.path.join(in_path, "events.csv"), "w") as f:
    f.write("event_id,event_type,event_time\n")
    f.write("1,view,2024-01-15 10:00:00\n")
    f.write("2,buy,2024-01-15 10:04:00\n")
    f.write("3,view,2024-01-15 10:09:00\n")

events = (
    spark.readStream
        .schema("event_id INT, event_type STRING, event_time TIMESTAMP")
        .option("header", True)
        .csv(in_path)
)

windowed = (
    events.withWatermark("event_time", "10 minutes")
          .groupBy(F.window("event_time", "5 minutes"), "event_type")
          .count()
)

query = (
    windowed.writeStream
        .outputMode("update")
        .format("console")
        .option("checkpointLocation", checkpoint)
        .trigger(availableNow=True)
        .start()
)
query.awaitTermination()
```

| Line | What it does |
| --- | --- |
| 1-3 | Imports `os`, `tempfile` and the functions module as `F`. |
| 5-8 | Creates a temporary directory and the input and checkpoint paths. |
| 10-14 | Writes a small CSV file with three events. |
| 16-21 | Reads the events as a stream with a typed `event_time` column. |
| 23-27 | Allows 10 minutes of lateness, groups into 5-minute windows per event type, and counts. |
| 29-37 | Writes updates to the console with a checkpoint and waits for the query to finish. |

Expected output:

```output
+-------------------+----------+-----+
|             window|event_type|count|
+-------------------+----------+-----+
|2024-01-15 10:00:00|      view|    1|
|2024-01-15 10:00:00|       buy|    1|
|2024-01-15 10:05:00|      view|    1|
+-------------------+----------+-----+
```

## Common mistakes

- **Watermarking a non-timestamp column**: Spark rejects or cannot use it.
- **Expecting `complete` mode to drop old rows**: it keeps the full result.
- **A watermark shorter than real lateness**: late data is silently dropped.
- **Forgetting watermarks in stream-stream joins or deduplication**: state grows forever.

## Practice

```quiz
{
  "question": "What does withWatermark('event_time', '10 minutes') mean?",
  "options": ["Wait 10 minutes before starting", "Drop or clean state older than max event time minus 10 minutes", "Buffer for 10 minutes on disk", "Emit every 10 minutes"],
  "answer": 1,
  "explanation": "The watermark is a moving threshold based on the maximum event time seen, with a 10-minute allowance for late data."
}
```

```exercise
{
  "title": "Final windows only",
  "prompt": "Aggregate events into 5-minute windows with a 10-minute watermark and emit only final windows.",
  "starter": "windowed = events.withWatermark(...).groupBy(...)...\nquery = windowed.writeStream...",
  "solution": "windowed = (events.withWatermark(\"event_time\", \"10 minutes\")\n    .groupBy(F.window(\"event_time\", \"5 minutes\"), \"event_type\").count())\nquery = (windowed.writeStream\n    .outputMode(\"append\")\n    .format(\"console\")\n    .option(\"checkpointLocation\", checkpoint)\n    .start())",
  "explanation": "In append mode a window is emitted only after the watermark passes its end, so each window appears once."
}
```

## Summary

Watermarks bound lateness and state using event time. They let windows close, enable append output for aggregations, and keep deduplication and joins finite. Choose the delay from measured lateness, and remember that complete mode keeps everything.

See also [Structured Streaming](structured-streaming.html).
