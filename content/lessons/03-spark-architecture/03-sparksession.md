---
title: SparkSession
summary: Use the entry point that ties together DataFrames, SQL, configuration and the SparkContext.
minutes: 12
level: Beginner
tags: [spark, sparksession, sql, configuration]
---

## What is it?

`SparkSession` is the entry point to Spark in modern applications. It gives you DataFrames, SQL, reads and writes, configuration and the underlying `SparkContext`. Create it once and reuse it.

## Example

A nightly job creates a session named `daily_orders`, sets the shuffle partition count, reads events, registers a temp view and runs SQL.

## How it works

`SparkSession.builder` is a chain of settings that ends in `getOrCreate()`.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">builder</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">SparkSession</span><span class="flow-arrow">→</span><span class="flow-box">DataFrame / SQL</span></div>
  <div class="flow-row"><span class="flow-box">SparkSession</span><span class="flow-arrow">→</span><span class="flow-box">read / write</span><span class="flow-box">conf</span><span class="flow-box">catalog</span></div>
  <figcaption>One session object is the front door to every Spark API in your application.</figcaption>
</figure>

- `getOrCreate()` returns the active session if one exists, or creates a new one.
- `spark.conf` reads and writes runtime settings.
- `spark.sql(...)` runs SQL against temp views and catalog tables.
- `spark.read` and `spark.write` build readers and writers.
- `spark.sparkContext` exposes the lower-level RDD API and cluster info.

## Code

Input: a JSON file with events such as `{"event_id": "e1", "event_type": "click"}`.

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("session-demo").getOrCreate()
spark.conf.set("spark.sql.shuffle.partitions", "8")
df = spark.read.json("data/events.json")
df.createOrReplaceTempView("events")
spark.sql("SELECT event_type, count(*) AS n FROM events GROUP BY event_type").show()
print(spark.version)
```

| Line | What it does |
| --- | --- |
| 1 | Imports the session class. |
| 3 | Creates or reuses a session named `session-demo`. |
| 4 | Sets the number of partitions used after a shuffle. |
| 5 | Reads JSON events into a DataFrame. |
| 6 | Registers the DataFrame as a temporary SQL view. |
| 7 | Runs a grouped SQL query and prints the result. |
| 8 | Prints the Spark version. |

Expected output:

```output
+----------+---+
|event_type|  n|
+----------+---+
|     click|  2|
|      view|  1|
+----------+---+

4.3.0
```

## Common mistakes

- **Creating many sessions.** Reuse the active one with `getOrCreate()`.
- **Forgetting to register the view.** SQL cannot see a DataFrame until it has a name.
- **Building SQL with Python f-strings.** Prefer parameters or DataFrame filters to avoid injection and quoting bugs.
- **Stopping the session in a shared notebook.** It breaks later cells.

## Practice

```quiz
{
  "question": "What does SparkSession.builder.getOrCreate() return when a session already exists?",
  "options": ["A new cluster", "The existing active session", "An error", "A SparkContext only"],
  "answer": 1,
  "explanation": "getOrCreate() reuses the active session instead of creating a second one."
}
```

```exercise
{
  "title": "Session and temp view",
  "prompt": "Create a session, read the orders CSV, register it as `orders` and count rows per status with SQL.",
  "starter": "from pyspark.sql import SparkSession\nspark = SparkSession.builder.appName(\"practice\").getOrCreate()\n# read, register, query",
  "solution": "from pyspark.sql import SparkSession\nspark = SparkSession.builder.appName(\"practice\").getOrCreate()\ndf = spark.read.csv(\"data/orders.csv\", header=True, inferSchema=True)\ndf.createOrReplaceTempView(\"orders\")\nspark.sql(\"SELECT status, count(*) AS n FROM orders GROUP BY status\").show()",
  "explanation": "The temp view exposes the DataFrame to SQL for the life of the session, and the query aggregates it."
}
```

## Summary

SparkSession is the single entry point for DataFrames, SQL, reads, writes and configuration. Build it once with `getOrCreate()`, set configs deliberately, and use temp views to mix DataFrame and SQL work.

See also [Creating a SparkSession](../04-pyspark-fundamentals/creating-sparksession.html) — to create a session in a local project and verify the setup.
