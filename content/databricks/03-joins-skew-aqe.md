# Module 3 — Joins, skew, AQE, and memory

## Q16. Which join strategies does Spark use?

| Strategy | When it wins | Risk |
|---|---|---|
| Broadcast hash | One side is small enough to copy to every executor | Driver or executor memory if the small side grows |
| Sort merge | Both sides are large | Two shuffles and two sorts |
| Shuffle hash | Medium side fits per partition | Memory pressure on a skewed key |

Broadcast hash copies the small table to every executor as a hash map and streams the large table past it, with no shuffle of the large side. Use it when one side is genuinely small, often tens of MB.

```python
from pyspark.sql.functions import broadcast
orders.join(broadcast(stores), 'store_id')
```

Sort merge shuffles both sides by join key, sorts and merges; it is the safe default for two large tables, but skew shows as one slow reducer. Broadcast hints are static: if the small table grows, remove the hint or let AQE switch strategies.

## Q17. What does AQE do?

Adaptive Query Execution re-plans a query while it runs, using real shuffle statistics. It is on by default. After a shuffle stage finishes it can:

- Merge tiny shuffle partitions (default 200 partitions).
- Split skewed partitions into sub-partitions.
- Switch sort merge to broadcast if one side turns out small.

AQE only splits skew at shuffle boundaries for certain operations; a hot key in a broadcast or an inherently serial aggregation may still need code changes.

## Q18. One key holds 60% of the rows. How do you fix the join?

1. Confirm it: `groupBy(key).count()` sorted descending.
2. Check junk keys first: `NULL`, `0` or `"unknown"` is often the hot key; filter or handle it separately.
3. Broadcast the other side if it is small, so the large side is not shuffled.
4. Let AQE split the skewed partition.
5. Salt as a last resort: add a random suffix to the hot key on the big side and replicate the small side for each salt value.

```python
big = big.withColumn('salt', (F.rand() * 8).cast('int'))
small_salted = small.crossJoin(spark.range(8).withColumnRenamed('id', 'salt'))
big.join(small_salted, ['key', 'salt'])
```

Salting turns one key with 60% of rows into 8 keys with about 7.5% each, at the cost of duplicating the small side and an extra shuffle. If the skewed key comes from a bad join (for example a NULL join), fix the semantics instead.

## Q19. What is spill?

A partition did not fit in execution memory, so Spark wrote part of it to disk. It is not an error, but disk I/O and serialisation are slow.

Fixes, in order: more, smaller partitions; fewer columns; reduce data earlier with filter or aggregate before the shuffle; more memory per core.

Spill after a shuffle often comes from a single huge partition (skew) or an oversized join build side. Adding nodes only helps when the cause is total data, not a few oversized partitions.

## Q20. When should you cache?

Cache when the same DataFrame is reused by several actions; otherwise each action recomputes the lineage. Do not cache for a single action, very large DataFrames that do not fit memory, or on Databricks where the disk cache already keeps remote Parquet on local SSD.

Cache expensive, reused intermediate results and `unpersist()` when finished. Measure with the Spark UI storage tab.

## Check yourself

1. Which join between a 10 GB fact and a 5 MB dimension, and what can go wrong later?
2. What information does AQE gain that the planner lacks?
3. One task has 50x the median input size. Give the fix ladder.
4. A job spills 80 GB. Name three changes, in order.
5. A DataFrame is used in one `write` only. Should you cache?

<details>
<summary>Answers</summary>

1. Broadcast hash join; the danger is the dimension growing or the hint going stale.
2. Actual shuffle partition sizes and row counts after preceding stages.
3. Confirm the key; handle junk keys; broadcast the small side; rely on AQE; salt last.
4. Smaller partitions, drop unneeded columns, reduce before the shuffle, then more memory per core.
5. No; there is no reuse, so it only consumes memory and adds overhead.
</details>
