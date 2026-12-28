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

**Spark Connect** makes Python a thin client that sends calls over gRPC to a remote Spark server, which plans and runs jobs. **Spark Declarative Pipelines (SDP)** lets you declare target tables and the flows that fill them; the engine maintains them, including change data capture.

## Example

A customer feed sends changes all day; keep each customer's city history with start and end values. SDP declares one Auto CDC flow with keys, sequence and `STORED AS SCD TYPE 2`; the engine applies changes in sequence order.

## How it works

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">Python client</span><span class="flow-arrow">→ gRPC →</span><span class="flow-box">Spark Connect server</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">Cluster jobs</span></div>
  <div class="flow-row"><span class="flow-box">CDC events</span><span class="flow-arrow">→</span><span class="flow-box">Auto CDC flow</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">SCD2 target table</span></div>
  <figcaption>Connect serves thin clients remotely. SDP flows maintain target tables from declared contracts.</figcaption>
</figure>

1. The client opens a session with `remote("sc://host:port")`.
2. The server plans each call with Catalyst and runs tasks.
3. Results stream back to the client.

SDP works the same way:

- You declare a table and its flows: source, keys, sequence, delete condition.
- The pipeline runner executes flows incrementally and restarts safely.
- For SCD Type 2, the engine adds `__START_AT` and `__END_AT`; the current row keeps `__END_AT IS NULL`.

SDP definitions need `spark-pipelines`, not plain scripts; SCD Type 2 needs a DSv2 catalog such as Iceberg or Delta.

## Code

Local classic-mode equivalent; swap `master("local[*]")` for `remote("sc://localhost:15002")` for Connect.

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

| Line | What it does |
| --- | --- |
| 1 | Imports the `SparkSession` class. |
| 3 | Comments how to switch this code to a Connect server. |
| 4 | Opens a session as a context manager for the block. |
| 5-13 | Builds the CDC events DataFrame with four rows. |
| 14 | Registers the events as the temp view `cdc_events`. |
| 15-19 | Runs SQL that ranks events per customer, keeps rank 1 non-delete rows, and sorts by customer. |
| 20 | Prints the current-version table. |
| 21 | Prints how many current customers remain. |

Expected output:

```output
+-----------+----+-------+
|customer_id|city|version|
+-----------+----+-------+
|          1|York|      2|
+-----------+----+-------+

current customers: 1
```

## Common mistakes

- **Running SDP definitions as a plain script or `CREATE FLOW` in `spark.sql`**: they need a `spark-pipelines` runner.
- **Targeting plain files with SCD Type 2**: it needs a DSv2 catalog such as Iceberg or Delta.
- **Forgetting the sequence column**: without a good `SEQUENCE BY`, late events win incorrectly.

## Practice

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

Spark Connect makes Python a thin gRPC client of a remote Spark server, with context-managed sessions and 4.3 REST endpoints. SDP turns target tables into declared contracts, and Auto CDC with `STORED AS SCD TYPE 2` maintains history on DSv2 catalogs. Hand-written merges are covered in [SCD Type 1 and Type 2](../11-production-data-engineering/scd-type-1-type-2.html).
