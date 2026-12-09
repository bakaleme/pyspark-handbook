---
title: "Spark Connect and Declarative Pipelines"
summary: "Run PySpark as a thin client over Spark Connect gRPC, and declare SCD Type 2 pipelines with Spark Declarative Pipelines."
minutes: 16
level: Advanced
tags: [spark-connect, declarative-pipelines, grpc, scd-type-2]
video: spark-connect-serverless
videoCaption: "Two ways to run PySpark"
chapters:
  - { time: 0, label: "Two ways to run PySpark" }
  - { time: 5, label: "Classic PySpark couples Python to a Driver J…" }
  - { time: 11, label: "That JVM is heavy, local, and version-couple…" }
  - { time: 17, label: "Spark Connect keeps the client thin" }
  - { time: 22, label: "The client sends an unresolved plan over gRPC" }
  - { time: 27, label: "Catalyst optimizes it; executors run the tasks" }
  - { time: 31, label: "Arrow batches and operation IDs flow back to…" }
  - { time: 36, label: "In Spark 4.3 the operation ID is REST-inspec…" }
  - { time: 41, label: "DataFrames and SQL run everywhere; RDDs stay…" }
---

## What is it?

**Spark Connect** splits the client from the server. Your Python code is a thin client. It sends requests over gRPC to a remote Spark server. The server builds plans and runs the jobs.

**Spark Declarative Pipelines (SDP)** lets you declare target tables and the flows that fill them. You state the contract. The pipeline engine maintains the tables, including change data capture.

Databricks Connect and Databricks serverless notebooks use this same client-server architecture.

## Why do we need it?

Classic PySpark starts a JVM inside your Python process. That is heavy on laptops and awkward for remote clusters.

With Connect, the client stays light. One server can serve many clients. Sessions and operations can be inspected centrally.

SDP removes hand-written orchestration. You do not write retry loops, merge code or checkpoint bookkeeping for every table. Spark 4.3 adds Auto CDC SCD Type 2, so history tracking is declarative too.

## A simple real-world example

A customer feed sends changes all day. For each customer you must keep every city they lived in, with start and end values.

Hand-coded version: read the feed, sort by version, close old rows, insert new rows, handle late events, retry failures.

SDP version: declare the target table, declare one Auto CDC flow with keys, sequence column and `STORED AS SCD TYPE 2`. The engine applies inserts, updates and deletes in sequence order.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Python client</span><span class="flow-arrow">→ gRPC →</span><span class="flow-box">Spark Connect server</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Cluster jobs</span></div>
  <div class="flow-row"><span class="flow-box">CDC events</span><span class="flow-arrow">→</span><span class="flow-box">Auto CDC flow</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">SCD2 target table</span></div>
  <figcaption>Connect serves thin clients remotely. SDP flows maintain target tables from declared contracts.</figcaption>
</figure>

Connect in four steps:

1. The client opens a session with a `remote("sc://host:port")` URL.
2. Each DataFrame call is serialized and sent to the server.
3. The server plans with Catalyst and runs tasks on the cluster.
4. Results stream back to the client as rows.

SDP in four steps:

1. You declare a streaming table or materialized view.
2. You declare flows into it: source, keys, sequence column, delete condition.
3. The pipeline runner executes flows incrementally and restarts safely.
4. For SCD Type 2, the engine adds `__START_AT` and `__END_AT`. The current row for a key has `__END_AT IS NULL`.

SDP definitions are not plain scripts. They run inside `spark-pipelines` (or Databricks pipelines), which provides the pipeline context. Calling them in a normal `python file.py` run fails by design.

SCD Type 2 also needs a Data Source V2 catalog with row-level operations, such as Apache Iceberg or Databricks Delta Lake. Plain Parquet files cannot maintain versioned rows.

## PySpark syntax

Connect client with the `with` context manager. Exiting the block closes the client session:

```python
from pyspark.sql import SparkSession

with SparkSession.builder.remote("sc://localhost:15002").getOrCreate() as spark:
    spark.range(10).show()
```

Local iteration: point `remote` at `local[*]` and set `SPARK_LOCAL_CONNECT_REUSE=1` so repeated local sessions reuse the embedded server:

```bash
SPARK_LOCAL_CONNECT_REUSE=1 python my_job.py
```

Spark 4.3 adds Connect REST endpoints to list and inspect sessions and operations, plus operation IDs for end-to-end request attribution in logs.

Declare an SCD Type 2 flow in SDP Python:

```python
import pyspark.pipelines as dp

dp.create_streaming_table("customers_scd2")
dp.create_auto_cdc_flow(
    target="customers_scd2",
    source="cdc_events",
    keys=["customer_id"],
    sequence_by="version",
    apply_as_deletes="op = 'DELETE'",
    except_column_list=["op"],
    stored_as_scd_type=2,
    track_history_column_list=["city"],
)
```

The same contract in SDP SQL. Run this in a pipeline definition file, not in `spark.sql` on a laptop:

```sql
CREATE OR REFRESH STREAMING TABLE customers_scd2;

CREATE FLOW customers_scd2_flow AS
AUTO CDC INTO customers_scd2
FROM stream(cdc_events)
KEYS (customer_id)
APPLY AS DELETE WHEN op = 'DELETE'
SEQUENCE BY version
COLUMNS * EXCEPT (op)
STORED AS SCD TYPE 2
TRACK HISTORY ON (city);
```

## Commonly used code

This is the local classic-mode equivalent of the same contract. Swap `master("local[*]")` for `remote("sc://localhost:15002")` on a Connect server. Everything inside the block stays unchanged.

```python
from pyspark.sql import SparkSession

# Swap master("local[*]") for remote("sc://localhost:15002") on a Connect server.
with SparkSession.builder.appName("sdp-contract").master("local[*]").getOrCreate() as spark:
    events = spark.createDataFrame(
        [
            (1, "Leeds", 1, "UPSERT"),
            (1, "York", 2, "UPSERT"),
            (2, "Hull", 1, "UPSERT"),
            (2, "Hull", 2, "DELETE"),
        ],
        ["customer_id", "city", "version", "op"],
    )
    events.createOrReplaceTempView("cdc_events")
    current = spark.sql(
        "SELECT customer_id, city, version FROM ("
        "SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY version DESC) AS rn "
        "FROM cdc_events) WHERE rn = 1 AND op <> 'DELETE' ORDER BY customer_id"
    )
    current.show()
    print("current customers:", current.count())
```

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 1 | Imports the `SparkSession` class. |
| 3 | Comments how to switch this code to a Connect server. |
| 4 | Opens a session as a context manager for the block. |
| 5 | Starts building the CDC events DataFrame. |
| 6 | Opens the list of event rows. |
| 7 | Adds customer 1 in Leeds at version 1. |
| 8 | Adds customer 1 in York at version 2. |
| 9 | Adds customer 2 in Hull at version 1. |
| 10 | Adds a delete event for customer 2 at version 2. |
| 11 | Closes the list of event rows. |
| 12 | Names the four event columns. |
| 13 | Ends the DataFrame creation call. |
| 14 | Registers the events as the temp view `cdc_events`. |
| 15 | Starts the SQL query that keeps the latest event per key. |
| 16 | Starts selecting the output columns in the outer query. |
| 17 | Ranks events per customer, newest version first. |
| 18 | Keeps rank 1 rows that are not deletes, sorted by customer. |
| 19 | Ends the `spark.sql` call. |
| 20 | Prints the current-version table. |
| 21 | Prints how many current customers remain. |

## Sample input

```text
customer_id | city  | version | op
1           | Leeds | 1       | UPSERT
1           | York  | 2       | UPSERT
2           | Hull  | 1       | UPSERT
2           | Hull  | 2       | DELETE
```

## Expected output

```output
+-----------+----+-------+
|customer_id|city|version|
+-----------+----+-------+
|          1|York|      2|
+-----------+----+-------+

current customers: 1
```

## Common mistakes

- **Running SDP definitions as a plain script.** `create_auto_cdc_flow` needs a pipeline context from `spark-pipelines`.
- **Running `CREATE FLOW` in `spark.sql`.** A pipeline runner must execute the flow.
- **Targeting plain files with SCD Type 2.** Versioned rows need a DSv2 row-level catalog such as Iceberg or Delta.
- **Forgetting the sequence column.** Auto CDC orders events by `SEQUENCE BY`. Without a good sequence, late events win incorrectly.
- **Leaving control columns in the target.** Exclude columns such as `op` with `COLUMNS * EXCEPT (op)`.
- **Expecting Connect clients to run the JVM locally.** The server runs Spark. The client only sends plans.

## Performance tips

- Reuse one Connect session per job. Session setup is the hidden cost on small queries.
- Use `SPARK_LOCAL_CONNECT_REUSE=1` locally so iteration does not restart an embedded server each run.
- Give each operation ID to support when you file a server-side failure. It links client logs to server logs.
- Let Auto CDC handle deduplication by sequence. Do not pre-sort or deduplicate feeds by hand.
- Track history only on columns that matter with `TRACK HISTORY ON (...)`. Fewer tracked columns mean fewer version rows.

## Interview questions

1. How does Spark Connect change where the JVM runs?
2. What does the `with SparkSession.builder.remote(...)` block guarantee on exit?
3. What are operation IDs in Spark Connect used for?
4. What do `KEYS`, `SEQUENCE BY` and `STORED AS SCD TYPE 2` mean in an Auto CDC flow?
5. Why does SCD Type 2 need a DSv2 row-level catalog?

## Practice exercises

```quiz
{
  "question": "In an SDP Auto CDC flow, what makes a row the current version in an SCD Type 2 target?",
  "options": ["The row with the smallest version", "The row whose __END_AT is NULL", "The first row inserted for the key", "Any row, order does not matter"],
  "answer": 1,
  "explanation": "SCD Type 2 closes old versions by setting __END_AT. Exactly one row per key keeps __END_AT NULL: the current version."
}
```

```exercise
{
  "title": "Latest event per customer in SQL",
  "prompt": "Given the cdc_events temp view, write SQL that returns customer_id, city and version for the highest version per customer, excluding DELETE events, sorted by customer_id.",
  "starter": "current = spark.sql(\"SELECT customer_id, city, version FROM (...) WHERE rn = 1 AND op <> 'DELETE' ORDER BY customer_id\")",
  "solution": "current = spark.sql(\"SELECT customer_id, city, version FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY version DESC) AS rn FROM cdc_events) WHERE rn = 1 AND op <> 'DELETE' ORDER BY customer_id\")\ncurrent.show()",
  "explanation": "ROW_NUMBER picks the newest event per key. Filtering deletes removes closed customers, leaving the current-version contract that SDP SCD Type 2 maintains for you."
}
```

## Summary

Spark Connect makes Python a thin gRPC client of a remote Spark server, with sessions you can manage with `with` and inspect through the 4.3 REST endpoints. Spark Declarative Pipelines turn target tables into declared contracts. Auto CDC with `STORED AS SCD TYPE 2` maintains versioned history on a DSv2 catalog, so you stop hand-coding merge and orchestration logic — the hand-written version of those merges is [SCD Type 1 and Type 2](../11-production-data-engineering/scd-type-1-type-2.html).
