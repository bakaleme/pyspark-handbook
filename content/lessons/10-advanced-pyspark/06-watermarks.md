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

A **watermark** is a moving threshold based on event time:

```text
watermark = max event time seen so far - allowed delay
```

```python
events.withWatermark("event_time", "10 minutes")
```

Rows and state older than the watermark are considered "too late" and are dropped or
cleaned up.

## Why do we need it?

Streaming aggregations keep state forever unless something bounds them. A window per
minute over a year is millions of windows. Memory grows without limit.

A watermark tells Spark how late data may arrive, so it knows when a window is final and
can release its state. It also lets `append` output mode emit a window only once it is
complete.

## A simple real-world example

Sensors send readings with an `event_time`. Network delays mean a reading from 10:05 may
arrive at 10:12. With a 10-minute watermark:

- A reading up to 10 minutes late still updates its window.
- State for windows older than the watermark is freed.
- In append mode, a window is emitted after the watermark passes its end.

## How it works

```text
event time    10:00   10:05   10:10   10:15   10:20
                       ▲
max seen ──────────────┘
watermark (delay 10m) ──────────▲
                              10:15

events before 10:15 are dropped from state in append mode
```

- Event time comes from the data. Processing time is when Spark sees it.
- The watermark follows the maximum event time, not the clock.
- In `append` mode, a window is output once the watermark passes its end.
- In `update` mode, results are emitted as they change; state is still cleaned.
- In `complete` mode, the whole result is kept; the watermark does not bound the output.
- Stream-stream joins maintain a watermark on each side.
- `dropDuplicatesWithinWatermark` deduplicates with bounded state.
- **Spark 4.3:** Incremental state cleanup for streaming `dropDuplicates` reduces retained state, and a watermark restart correctness fix (`SPARK-59315`) keeps resumed queries correct.

## PySpark syntax

```python
events = events.withWatermark("event_time", "10 minutes")

windowed = (
    events.groupBy(F.window("event_time", "5 minutes"), "event_type")
          .count()
)

deduped = events.withWatermark("event_time", "1 hour") \
                 .dropDuplicatesWithinWatermark(["event_id"])
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 16–21 | Reads events as a stream with a typed `event_time` column. |
| 24 | Allows 10 minutes of lateness and tracks the watermark. |
| 25 | Groups into 5-minute windows per event type and counts. |
| 29–36 | Writes updates to the console, checkpointing state via `checkpointLocation` on line 33. |

## Sample input

```text
event_id,event_type,event_time
1,view,2024-01-15 10:00:00
2,buy,2024-01-15 10:04:00
3,view,2024-01-15 10:09:00
```

## Expected output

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
- **A watermark much longer than needed**: state grows and windows stay open.
- **Using processing time instead of event time**: late data is misjudged.
- **Forgetting watermarks in stream-stream joins**: state grows forever.
- **Deduplicating without a watermark**: state grows with every key seen.

## Performance tips

- Set the watermark from measured lateness, not a guess.
- Use `append` mode when you only need final windows.
- Keep window size and delay in a sensible ratio.
- Monitor state size and late-input metrics in the query progress.
- Deduplicate with `dropDuplicatesWithinWatermark` for bounded state.

## Interview questions

1. How is the watermark computed?
2. What happens to data older than the watermark?
3. Why does `append` mode require a watermark for aggregations?
4. Does a watermark affect `complete` output mode?
5. How do watermarks help deduplication?

## Practice exercises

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

Watermarks bound lateness and state using event time. They let windows close, enable
append output for aggregations, and keep deduplication and joins finite. Choose the delay
from measured lateness, and remember that complete mode keeps everything.

See also [Structured Streaming](structured-streaming.html) — for the streaming queries watermarks bound.
