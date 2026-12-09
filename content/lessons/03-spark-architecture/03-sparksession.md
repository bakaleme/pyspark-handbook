---
title: SparkSession
summary: Use the entry point that ties together DataFrames, SQL, configuration and the SparkContext.
minutes: 12
level: Beginner
tags: [spark, sparksession, sql, configuration]
---

## What is it?

`SparkSession` is the entry point to Spark in modern applications. It gives you:

- DataFrame and Dataset creation,
- SQL execution,
- reading and writing data,
- configuration access,
- the underlying `SparkContext`.

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("app").getOrCreate()
```

## Why do we need it?

Every Spark operation needs a session. It holds the configuration, the catalog of tables,
and the connection to the cluster. Creating it once and reusing it avoids conflicts and
keeps settings consistent across a job.

## A simple real-world example

A nightly job:

1. creates a session named `daily_orders`,
2. sets the shuffle partition count for the cluster size,
3. reads events, registers a temp view and runs SQL,
4. exits, which stops the session.

## How it works

`SparkSession.builder` is a chain of settings that ends in `getOrCreate()`:

```text
builder → master / appName / config → getOrCreate() → SparkSession
```

- `getOrCreate()` returns the active session if one exists, or creates a new one.
- `spark.conf` reads and writes runtime settings.
- `spark.sql(...)` runs SQL against temp views and catalog tables.
- `spark.read` / `spark.write` build readers and writers.
- `spark.sparkContext` exposes the lower-level RDD API and cluster info.

<figure class="concept-figure">
  <div class="flow-row"><span class="flow-box">builder</span><span class="flow-arrow">→</span><span class="flow-box flow-box-accent">SparkSession</span><span class="flow-arrow">→</span><span class="flow-box">DataFrame / SQL</span></div>
  <div class="flow-row"><span class="flow-box">SparkSession</span><span class="flow-arrow">→</span><span class="flow-box">read / write</span><span class="flow-box">conf</span><span class="flow-box">catalog</span></div>
  <figcaption>One session object is the front door to every Spark API in your application.</figcaption>
</figure>

## PySpark syntax

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("demo").getOrCreate()
spark.conf.set("spark.sql.shuffle.partitions", "8")
df = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
df.createOrReplaceTempView("orders")
spark.sql("SELECT status, count(*) FROM orders GROUP BY status").show()
```

## Commonly used code

```python
from pyspark.sql import SparkSession
spark = SparkSession.builder.appName("session-demo").getOrCreate()
spark.conf.set("spark.sql.shuffle.partitions", "8")
df = spark.read.json("data/events.json")
df.createOrReplaceTempView("events")
spark.sql("SELECT event_type, count(*) AS n FROM events GROUP BY event_type").show()
print(spark.version)
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the session class. |
| 2 | Creates or reuses a session named `session-demo`. |
| 3 | Sets the number of partitions used after a shuffle. |
| 4 | Reads JSON events into a DataFrame. |
| 5 | Registers the DataFrame as a temporary SQL view. |
| 6 | Runs a grouped SQL query and prints the result. |
| 7 | Prints the Spark version. |

## Sample input

```text
{"event_id": "e1", "event_type": "click"}
{"event_id": "e2", "event_type": "view"}
{"event_id": "e3", "event_type": "click"}
```

## Expected output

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

- **Creating many sessions**: reuse the active one with `getOrCreate()`.
- **Changing config too late**: some settings only apply before the session starts.
- **Forgetting to register the view**: SQL cannot see a DataFrame until it has a name.
- **Using `spark.sql` with Python f-strings for values**: prefer parameters or DataFrame
  filters to avoid injection and quoting bugs.
- **Stopping the session in a shared notebook**: it breaks later cells.

## Performance tips

- Set `spark.sql.shuffle.partitions` to fit your data, not the default 200 blindly.
- Enable AQE (`spark.sql.adaptive.enabled`) for adaptive shuffle sizing.
- Use `spark.conf.get(...)` to verify a setting actually took effect.
- Keep one session per application; reuse cached tables across steps.
- Use `spark.catalog` to inspect tables instead of guessing.

## Interview questions

1. What is the difference between SparkSession and SparkContext?
2. What does `getOrCreate()` do?
3. How do you run SQL on a DataFrame?
4. Where do runtime configuration values live?
5. Why is creating multiple sessions a bad idea?

## Practice exercises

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

SparkSession is the single entry point for DataFrames, SQL, reads, writes and configuration.
Build it once with `getOrCreate()`, set configs deliberately, and use temp views to mix
DataFrame and SQL work. The SparkContext underneath still powers the lower-level APIs.

See also [Creating a SparkSession](../04-pyspark-fundamentals/creating-sparksession.html) — to create a session in a local project and verify the setup.
