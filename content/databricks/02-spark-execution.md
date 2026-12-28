# Module 2 — How Spark executes your code

## Q11. What happens when you run an action?

1. Action: `count()`, `write()`, `collect()` triggers work; before it, transformations only build a plan.
2. Plan: Catalyst turns the logical plan into an optimised physical plan.
3. Job: the driver submits the work.
4. Stages: a stage boundary occurs at every shuffle.
5. Tasks: one task handles one partition on one core.

```
Action -> Plan (Catalyst) -> Job -> Stage 1 --shuffle--> Stage 2 -> Tasks
```

A slow job is usually one slow stage; a slow stage is one or a few slow tasks. Narrow transformations stay in the same stage and pipeline together.

## Q12. Why is Spark lazy?

Transformations only extend a plan; work starts at an action. Seeing the whole query lets Catalyst push filters down, prune unused columns, reorder joins and pick a join strategy before reading data.

The plan graph is the lineage; if an executor is lost, Spark recomputes lost partitions from lineage.

## Q13. Narrow vs wide transformations

Narrow (`filter`, `select`, `withColumn`, `map`): each output partition depends on one input partition, so data does not move and work pipelines in one stage. Wide (`groupBy`, `join`, `distinct`, `repartition`, `orderBy`): output depends on many input partitions, so data is shuffled.

Shuffle is expensive: serialised, sent over the network, written to disk and read back. Check shuffle size first on a slow stage.

## Q14. `repartition(n)` vs `coalesce(n)`

| | `repartition(n)` | `coalesce(n)` |
|---|---|---|
| Shuffle | Full shuffle | Merges partitions, no full shuffle |
| Direction | Increase or decrease | Decrease only |
| Result | Even sizes | Can be uneven |
| Use when | Before a heavy join, or to fix imbalance | Cutting file count after a big filter |

After a selective filter, `coalesce` avoids a shuffle and produces fewer files. Before a skew-prone join, `repartition` on the key can spread load. Too many tiny output files is a small-file problem; fix it with OPTIMIZE or layout, not just coalesce.

## Q15. How do you read the Spark UI on a slow job?

1. Jobs tab: find the longest job, open its longest stage.
2. Stage summary: compare median and max task time; a max far above the median means skew.
3. Shuffle read/write: large bytes mean too much data is moving.
4. Spill: partitions do not fit execution memory, so Spark writes to disk.
5. SQL tab: check files pruned, join type and rows after each filter.

Adding nodes helps large, evenly distributed data. It does not fix skew, driver bottlenecks, bad joins or oversized partitions.

## Check yourself

1. Where do stage boundaries come from?
2. Why does laziness make Spark faster?
3. You run `groupBy` then `filter` then `count`. How many stages?
4. When is `coalesce(1)` a bad idea?
5. Median task 1s, max 9 min, shuffle read 40 GB. Name two likely causes.

<details>
<summary>Answers</summary>

1. Shuffle boundaries, where a stage must exchange data before the next runs.
2. Catalyst sees the whole query and can push filters down, prune columns and pick join strategies.
3. Two; the `groupBy` needs a shuffle and the filter pipelines into the map stage.
4. One task does all the work, losing parallelism and risking memory pressure.
5. Skew and too much shuffled data; check hot or junk keys, then broadcast, AQE or salting.
</details>
