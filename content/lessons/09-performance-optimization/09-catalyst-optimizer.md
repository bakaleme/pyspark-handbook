---
title: The Catalyst Optimizer
summary: See how Spark turns your DataFrame and SQL expressions into an efficient physical plan.
minutes: 15
level: Advanced
tags: [spark, performance, catalyst, optimizer, query-planning]
---

## What is it?

**Catalyst** is Spark SQL's query optimizer. It takes your DataFrame or SQL query as a
logical plan and rewrites it into a faster physical plan.

```python
df.filter(F.col("amount") > 100).select("id", "amount")
```

You describe *what* you want. Catalyst decides *how* to get it.

## Why do we need it?

The same result can be computed in many ways. Reading all columns versus two, filtering
before or after a join, joining the small table first: these choices can change runtime
by orders of magnitude.

Catalyst applies rules automatically so you do not hand-optimize every query. It is also
the reason the DataFrame API and SQL perform the same: both become Catalyst plans.

## A simple real-world example

You write:

```python
orders.join(customers, "customer_id").filter(F.col("country") == "US").select("order_id")
```

Catalyst can:

1. Push the `country` filter into the customers scan.
2. Remove columns that are never used.
3. Reorder the join if statistics say the other order is cheaper.
4. Choose a broadcast join if customers is small.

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

Common optimizer rules:

- **Predicate pushdown**: move filters closer to the source.
- **Column pruning**: read only used columns.
- **Constant folding**: compute `1 + 2` once.
- **Boolean simplification**: remove always-true conditions.
- **Join reordering**: join the smaller side first.
- **Null propagation**: simplify expressions that are always null.
- Spark 4.3 defaults include whole-stage codegen for `Union`,
  `ReplaceHashWithSortAgg`, and combining adjacent aggregations. Project Feather
  is opt-in via `spark.sql.optimizer.singleTaskExecution.enabled`.

## PySpark syntax

```python
df.explain()                 # simple physical plan
df.explain("extended")       # parsed, analyzed, optimized, physical
df.explain("formatted")      # readable tree
df.explain("cost")           # statistics and costs
df.explain("codegen")        # generated Java code
```

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

| Line | What it does |
| --- | --- |
| 12 | Starts the chained query definition. |
| 13 | Builds a logical plan with a join on `customer_id`. |
| 14 | Adds a filter on a column that comes from customers. |
| 15 | Keeps only two columns, which enables column pruning. |
| 18 | Prints all plan stages so you can compare analyzed and optimized plans. |

## Sample input

```text
orders
order_id | customer_id | amount | status
1        | 10          | 100.0  | paid
2        | 11          | 50.0   | pending
3        | 10          | 75.0   | paid

customers
customer_id | name  | country
10          | Ada   | US
11          | Linus | FI
```

## Expected output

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

The exact plan varies, but notice the filter moved into the customers scan and only the
needed columns are read.

## Common mistakes

- **Expecting Catalyst to optimize a Python UDF**: it is a black box to the optimizer.
- **Assuming SQL is faster than the DataFrame API**: both use Catalyst.
- **Overusing hints**: they override the optimizer's choices.
- **Not reading the optimized plan**: the analyzed plan still contains your original
  shape.
- **Ignoring statistics**: cost-based decisions need up-to-date table stats.
- **Believing every rule always fires**: plan shape, types and functions affect them.

## Performance tips

- Prefer built-in functions so Catalyst can optimize the expression.
- Filter and select early; the rules work better on smaller plans.
- Read `explain("extended")` and compare analyzed vs optimized.
- Collect table statistics (`ANALYZE TABLE`) for cost-based decisions.
- Remove hints once the data changes; re-check the plan.

## Interview questions

1. What are the main stages of Catalyst?
2. What is the difference between the analyzed and optimized plan?
3. Why can't Catalyst optimize a Python UDF?
4. How does Catalyst decide between join strategies?
5. Why do SQL and the DataFrame API produce the same plans?

## Practice exercises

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

Catalyst analyzes and rewrites your query before execution. It pushes filters, prunes
columns, reorders joins and picks a physical strategy. Write declarative queries with
built-in functions, then read the optimized plan to see what it did.

See also [Read a query plan with explain](../../cookbook.html#j-005) — to read the plan Catalyst produces for a query.
