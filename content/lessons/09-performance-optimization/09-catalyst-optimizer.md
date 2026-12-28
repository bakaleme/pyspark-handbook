---
title: The Catalyst Optimizer
summary: See how Spark turns your DataFrame and SQL expressions into an efficient physical plan.
minutes: 15
level: Advanced
tags: [spark, performance, catalyst, optimizer, query-planning]
---

## What is it?

**Catalyst** is Spark SQL's query optimizer. It takes your DataFrame or SQL query as a logical plan and rewrites it into a faster physical plan.

## Example

You write `orders.join(customers, "customer_id").filter(F.col("country") == "US").select("order_id")`. Catalyst pushes the country filter into the customers scan, removes unused columns, reorders the join if statistics say so, and chooses a broadcast join if customers is small.

## How it works

```text
DataFrame / SQL
      │
      ▼
Unresolved logical plan      (names not checked yet)
      │  Analysis (catalog, types)
      ▼
Analyzed logical plan
      │  Optimization rules + cost-based choices
      ▼
Optimized logical plan
      │  Physical planning strategies + cost model
      ▼
Selected physical plan
      │  Whole-stage codegen
      ▼
RDDs executed on the cluster
```

- **Predicate pushdown**: move filters closer to the source.
- **Column pruning**: read only used columns.
- **Constant folding and boolean simplification**: compute `1 + 2` once and remove always-true conditions.
- **Join reordering**: join the smaller side first.
- **Null propagation**: simplify expressions that are always null.

Spark 4.3 defaults include whole-stage codegen for `Union`, `ReplaceHashWithSortAgg`, and combining adjacent aggregations.

## Code

The input is three orders and two customers.

```python
from pyspark.sql import functions as F

orders = spark.createDataFrame(
    [(1, 10, 100.0, "paid"), (2, 11, 50.0, "pending"), (3, 10, 75.0, "paid")],
    ["order_id", "customer_id", "amount", "status"],
)
customers = spark.createDataFrame(
    [(10, "Ada", "US"), (11, "Linus", "FI")],
    ["customer_id", "name", "country"],
)

query = (
    orders.join(customers, "customer_id")
    .filter(F.col("country") == "US")
    .select("order_id", "amount")
)

query.explain("extended")
```

| Line | What it does |
| --- | --- |
| 1 | Imports the functions module as `F`. |
| 3-6 | Creates a small orders DataFrame. |
| 7-10 | Creates a small customers DataFrame. |
| 12-16 | Builds a join, a filter on a column from customers, and a two-column selection. |
| 18 | Prints all plan stages so you can compare analyzed and optimized plans. |

Expected output:

```output
== Optimized Logical Plan ==
Project [order_id, amount]
+- Join Inner, (customer_id)
   :- Project [order_id, customer_id, amount]
   :  +- Filter isnotnull(customer_id)
   :     +- Scan orders
   +- Project [customer_id]
      +- Filter ((isnotnull(country) AND (country = US)) AND isnotnull(customer_id))
         +- Scan customers

== Physical Plan ==
... BroadcastHashJoin ...
   ...
```

## Common mistakes

- **Expecting Catalyst to optimize a Python UDF**: it is a black box to the optimizer.
- **Assuming SQL is faster than the DataFrame API**: both use Catalyst.
- **Overusing hints**: they override the optimizer's choices.
- **Ignoring statistics**: cost-based decisions need up-to-date table stats.

## Practice

```quiz
{
  "question": "Which Catalyst phase resolves column names against the catalog?",
  "options": ["Parsing", "Analysis", "Optimization", "Codegen"],
  "answer": 1,
  "explanation": "Analysis resolves names and types using the catalog, producing the analyzed logical plan."
}
```

```exercise
{
  "title": "Read the optimized plan",
  "prompt": "Join orders and customers, filter country = 'US', and print the extended plan.",
  "starter": "query = orders.join(...).filter(...)\nquery.explain(...)",
  "solution": "query = orders.join(customers, \"customer_id\").filter(F.col(\"country\") == \"US\")\nquery.explain(\"extended\")",
  "explanation": "The extended plan shows the parsed, analyzed, optimized and physical forms so you can see the rewrites."
}
```

## Summary

Catalyst analyzes and rewrites your query before execution. It pushes filters, prunes columns, reorders joins and picks a physical strategy. Write declarative queries with built-in functions, then read the optimized plan to see what it did.

See also [Read a query plan with explain](../../cookbook.html#j-005).
