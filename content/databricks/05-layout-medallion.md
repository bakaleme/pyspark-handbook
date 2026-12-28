# Module 5 — Layout and the medallion architecture

## Q38. What is liquid clustering?

A layout method that groups rows with similar key values into the same files so filters on those keys read fewer files. It replaces partitioning and ZORDER for new tables and is the Databricks default recommendation.

```sql
CREATE TABLE sales.orders (order_id BIGINT, store_id INT, order_date DATE)
CLUSTER BY (store_id, order_date);

ALTER TABLE sales.orders CLUSTER BY (order_date);
OPTIMIZE sales.orders FULL;
```

Keys are logical, not folders: they change with `ALTER`, and new data is clustered incrementally with OPTIMIZE. No folder explosion for high-cardinality keys.

## Q39. Partitioning vs ZORDER vs liquid clustering

| | Partitioning | ZORDER | Liquid |
|---|---|---|---|
| Layout | One folder per value | Sorted inside files | Clustered files, no folders |
| High-cardinality key | Tiny files | Works | Works |
| Change keys | Rewrite the table | Re-run over data | ALTER, no forced rewrite |
| New data | Goes to its folder | Needs a re-run | Incremental with OPTIMIZE |
| Combine | With ZORDER | With partitions | Neither |

Partitioning suits low-cardinality stable filters such as date and fails on high-cardinality keys. ZORDER sorts within files for multiple columns but needs a rerun as new data arrives. Liquid clustering maintains layout incrementally and allows key changes.

## Q40. How does clustering make a query faster?

Delta stores min/max statistics per column per file. For a filter such as `store_id = 30`, Spark skips files whose range excludes 30.

```
Random: file1-4 all 1-99           -> reads 4
Clustered: 1-25, 26-50, 51-75, 76-99 -> reads 1
```

This is data skipping. Clustering narrows ranges so fewer files qualify.

## Q41. How do you choose clustering keys?

- Choose columns used in common filters and joins, not unused columns.
- Maximum 4 keys; 1 or 2 is often enough.
- Statistics cover the first 32 columns by default; columns beyond that cannot drive skipping unless configured.
- Skip correlated duplicates: if you cluster on date, do not add another column that is 1:1 with date.

More keys means more sorting work and less benefit per key.

## Q42. Would you ever still partition?

Yes. Keep partitioning on an existing large table with a stable low-cardinality filter if it already performs well. For new tables start with liquid clustering. Migrate only when partitioning causes a real problem such as too many tiny partitions or a changed key.

## Q43. Explain bronze, silver and gold

```
Sources -> BRONZE -> SILVER -> GOLD -> BI / ML
           evidence   truth      answers
```

- Bronze: raw, append-only, as received, plus ingest metadata (load time, source file). No cleaning or dropping rows.
- Silver: typed, deduplicated, validated, joined to reference data. Bad rows go to quarantine with a reason.
- Gold: business aggregates and models, facts and dimensions, ready for BI.

Bronze keeps the evidence, silver makes it correct, gold answers a business question. Three layers is common, not mandatory; each layer adds cost and latency.

## Q44. What goes in each layer, and who reads it?

| Layer | Do | Do not | Reader |
|---|---|---|---|
| Bronze | Keep source columns, add load metadata | Clean or drop rows | Data engineers |
| Silver | Cast, dedupe, apply rules, join reference data | Add report-specific maths | Engineers, data science |
| Gold | Aggregate, model facts and dimensions | Fix data quality here | BI and business |

Never fix quality first in gold; consumers inherit the bug and there is no single place to fix it.

## Q45. Why keep bronze if silver is clean?

Rules change and code has bugs. Bronze lets you replay the pipeline when a rule was wrong or a requirement changes, without asking the source team for deleted files. It is the audit trail. Extra raw storage is managed with retention and compaction.

## Q46. Is medallion compulsory?

No. It is a pattern, not a law. A small reference table may need two layers; a regulated feed may need four (raw, conformed, modelled, serving). Use only layers with clear jobs.

## Q47. How do you check that no rows were lost?

Reconcile counts at every hop. Rejected rows go to quarantine with a reason so every input row is accounted for:

```
bronze = silver + duplicates_removed + quarantined
12     = 10     + 1                  + 1
```

Assert this in the pipeline and alert on mismatch. No errors in the log does not prove no rows were lost.

## Q48. Silver has the right row count but revenue is wrong. What now?

Counts can hide value errors.

1. Compare `sum(amount)` per day between bronze and silver to find where totals diverge.
2. Check casts: a failed cast becomes NULL and `SUM` skips NULL.
3. Check joins: a duplicate lookup key multiplies rows.
4. Fix the rule, replay affected dates, and add a check that fails loudly next time.

## Check yourself

1. Why does partitioning by `customer_id` fail while liquid clustering on `customer_id` works?
2. What lets Spark skip a file, and what makes skipping effective?
3. Can you skip bronze and write straight to silver? What do you lose?
4. Silver has 10,000 rows and bronze has 10,500. What are the missing 500 and how do you prove it?
5. Gold revenue is 8% low while row counts match. What are your first two checks?

<details>
<summary>Answers</summary>
1. Partitioning creates one folder per customer (tiny files); liquid clustering groups rows into files by key without folders.
2. Per-file min/max column statistics; skipping works when clustered ranges are narrow and non-overlapping.
3. Yes for simple flows without replay or audit needs, but you lose raw evidence and cannot re-derive history.
4. Removed duplicates plus quarantined rows; prove it by summing both categories to 500.
5. Compare sum(amount) per day bronze vs silver; check casts producing NULL and lookup joins multiplying rows.
</details>
