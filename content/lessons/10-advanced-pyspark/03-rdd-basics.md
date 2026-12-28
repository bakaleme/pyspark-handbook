---
title: RDD Basics
summary: Work with Spark's low-level distributed collection, and know when a DataFrame is the better tool.
minutes: 15
level: Advanced
tags: [spark, advanced, rdd, pair-rdd, transformations]
---

## What is it?

An **RDD** (Resilient Distributed Dataset) is an immutable, partitioned collection of Python objects spread across the cluster. It was Spark's first API. DataFrames are built on the same execution engine, but RDDs give you raw Python objects instead of rows with a schema. RDD APIs (`sparkContext`, `.rdd`) are not supported on Spark Connect or Databricks Serverless.

## Example

A team receives plain text logs and wants the most frequent words. `flatMap` splits each line, `map` creates `(word, 1)` pairs and `reduceByKey` sums them; the result can be converted back to a DataFrame for SQL analysis.

## How it works

```diagram
{"name": "narrow-wide", "caption": "map and flatMap are narrow; reduceByKey needs a shuffle to bring each key together.", "alt": "RDD pipeline with narrow transformations and one wide reduceByKey step."}
```

- An RDD is split into partitions, one per task.
- **Transformations** (`map`, `filter`, `flatMap`) are lazy and build a lineage graph.
- **Actions** (`collect`, `count`, `take`, `saveAsTextFile`) trigger execution.
- If a partition is lost, Spark recomputes it from the lineage.
- **Pair RDDs** hold `(key, value)` tuples and unlock `reduceByKey`, `groupByKey`, `join` and `sortByKey`.

## Code

The input is three lines of text.

```python
sc = spark.sparkContext

lines = sc.parallelize(["spark is fast", "spark is fun", "python is flexible"])

word_counts = (
    lines.flatMap(lambda line: line.split(" "))
         .map(lambda word: (word, 1))
         .reduceByKey(lambda a, b: a + b)
)

print(word_counts.collect())

# convert back to a DataFrame for SQL-style work
df = spark.createDataFrame(word_counts, ["word", "count"])
df.orderBy("count", ascending=False).show()
```

| Line | What it does |
| --- | --- |
| 1 | Gets the `SparkContext` that creates and runs RDDs. |
| 3 | Creates an RDD from a local Python list of lines. |
| 5-9 | Splits each line into words, turns each word into a pair, and sums per word with `reduceByKey`. |
| 11 | Collects the small result to the driver for printing. |
| 13-15 | Converts the pair RDD back to a DataFrame and shows it sorted by count. |

Expected output:

```output
[('spark', 2), ('is', 3), ('fast', 1), ('fun', 1), ('python', 1), ('flexible', 1)]

+--------+-----+
|    word|count|
+--------+-----+
|      is|    3|
|   spark|    2|
|    fast|    1|
|     fun|    1|
|  python|    1|
|flexible|    1|
+--------+-----+
```

## Common mistakes

- **`collect()` on a huge RDD**: it moves everything to the driver.
- **`groupByKey` for aggregation**: it shuffles all values. Use `reduceByKey`.
- **Forgetting RDDs are lazy**: nothing runs until an action.
- **Using RDDs where DataFrames fit**: you lose Catalyst and codegen, and RDD APIs do not work on Spark Connect.

## Practice

```quiz
{
  "question": "Which RDD operation triggers execution?",
  "options": ["map", "filter", "flatMap", "count"],
  "answer": 3,
  "explanation": "count is an action; map, filter and flatMap only build the lineage."
}
```

```exercise
{
  "title": "Word count",
  "prompt": "Count words from an RDD of lines using flatMap, map and reduceByKey.",
  "starter": "counts = lines.flatMap(...).map(...).reduceByKey(...)",
  "solution": "counts = (lines.flatMap(lambda line: line.split(\" \"))\n               .map(lambda word: (word, 1))\n               .reduceByKey(lambda a, b: a + b))\nprint(counts.collect())",
  "explanation": "flatMap produces words, map makes pairs and reduceByKey aggregates each key with a shuffle."
}
```

## Summary

RDDs are Spark's low-level distributed collection: lazy transformations, actions that trigger work, and lineage for recovery. Use pair RDDs with `reduceByKey`, avoid `groupByKey`, and prefer DataFrames for structured data.

See also [Transformations vs Actions](../03-spark-architecture/transformations-vs-actions.html).
