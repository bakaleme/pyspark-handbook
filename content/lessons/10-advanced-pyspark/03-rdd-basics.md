---
title: RDD Basics
summary: Work with Spark's low-level distributed collection, and know when a DataFrame is the better tool.
minutes: 15
level: Advanced
tags: [spark, advanced, rdd, pair-rdd, transformations]
---

## What is it?

An **RDD** (Resilient Distributed Dataset) is an immutable, partitioned collection of
Python objects spread across the cluster. It was Spark's first API.

```python
rdd = spark.sparkContext.parallelize([1, 2, 3, 4])
rdd.map(lambda x: x * 2).collect()   # [2, 4, 6, 8]
```

DataFrames are built on top of the same execution engine, but RDDs give you raw Python
objects instead of rows with a schema.

**Spark Connect / Databricks note:** RDD APIs (`sparkContext`, `.rdd`) are **NOT supported** on Spark Connect or Databricks Serverless / Free Edition. Always use the DataFrame/SQL API for new code.

## Why do we need it?

RDDs are still useful for:

- Unstructured data where no schema fits.
- Legacy code and libraries written against the RDD API.
- Fine-grained control over partitioning and custom objects.
- Understanding what DataFrames actually do underneath.

They are also a good teaching tool: `map`, `filter` and `reduceByKey` show the
distributed model directly.

## A simple real-world example

A team receives plain text logs and wants the most frequent words. `flatMap` splits each
line, `map` creates `(word, 1)` pairs and `reduceByKey` sums them.

The result can be converted back to a DataFrame for SQL analysis.

## How it works

```diagram
{"name": "narrow-wide", "caption": "map and flatMap are narrow; reduceByKey needs a shuffle to bring each key together.", "alt": "RDD pipeline with narrow transformations and one wide reduceByKey step."}
```

- An RDD is split into partitions, one per task.
- **Transformations** (`map`, `filter`, `flatMap`) are lazy. They build a lineage graph.
- **Actions** (`collect`, `count`, `take`, `saveAsTextFile`) trigger execution.
- If a partition is lost, Spark recomputes it from the lineage.
- **Pair RDDs** hold `(key, value)` tuples and unlock `reduceByKey`, `groupByKey`,
  `join` and `sortByKey`.
- Shuffles happen for wide operations, just like DataFrames.

## PySpark syntax

```python
sc = spark.sparkContext

rdd = sc.parallelize([1, 2, 3])
rdd = sc.textFile(path)

rdd.map(lambda x: x + 1)
rdd.filter(lambda x: x > 1)
rdd.flatMap(lambda line: line.split(" "))
rdd.distinct()
rdd.take(5)
rdd.count()

pairs = rdd.map(lambda x: (x % 2, x))
pairs.reduceByKey(lambda a, b: a + b)
pairs.groupByKey()
```

## Commonly used code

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

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Gets the `SparkContext` that creates and runs RDDs. |
| 3 | Creates an RDD from a local Python list of lines. |
| 6 | Splits each line into words and flattens the lists into one RDD (`flatMap`). |
| 7 | Turns each word into a `(word, 1)` pair. |
| 8 | Shuffles pairs by key and sums the values for each word (`reduceByKey`). |
| 11 | Collects the small result to the driver for printing. |
| 14–15 | Converts the pair RDD back to a DataFrame and shows it sorted by count. |

## Sample input

```text
spark is fast
spark is fun
python is flexible
```

## Expected output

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
- **Expecting a stable order**: partitions have no guaranteed order. Sort explicitly.
- **Mixing RDDs and DataFrames constantly**: conversions lose schema and add overhead.
- **Using RDDs where DataFrames fit**: you lose Catalyst and codegen.

## Performance tips

- Prefer DataFrames for structured data.
- Use `reduceByKey` (map-side combine) over `groupByKey`.
- Use `mapPartitions` when you need to initialize something once per partition.
- Cache an RDD only when it is reused, and unpersist afterwards.
- Filter before shuffles, and control partitions with `repartition` or `coalesce`.

## Interview questions

1. What is an RDD and what does "resilient" mean?
2. Difference between a transformation and an action?
3. Why is `reduceByKey` better than `groupByKey`?
4. What is a pair RDD?
5. When would you still choose an RDD over a DataFrame?

## Practice exercises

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

RDDs are Spark's low-level distributed collection: lazy transformations, actions that
trigger work, and lineage for recovery. Use pair RDDs with `reduceByKey`, avoid
`groupByKey`, and prefer DataFrames for structured data.

See also [Transformations vs Actions](../03-spark-architecture/transformations-vs-actions.html) — for which RDD operations are lazy and which trigger work.
