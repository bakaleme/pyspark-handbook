# Module 1 — Foundations: the lakehouse, compute, and cost

## Q1. What is Databricks in one line?

A managed cloud platform where a team ingests, transforms, governs and serves data in one place. Each verb maps to a product:

- Transform: Apache Spark and Photon (vectorised C++ query engine)
- Store: Delta Lake, tables on object storage with a transaction log
- Govern: Unity Catalog
- Schedule: Lakeflow pipelines and Lakeflow Jobs

## Q2. Data lake vs warehouse vs lakehouse

- Data lake: cheap raw files, any format; weak writes, no schema or rules.
- Warehouse: structured, catalogued, fast BI; costly, poor fit for raw data.
- Lakehouse: a transaction log on top of the lake adds ACID tables, schema, versioning and fast reads on one copy of open files.

| | Data lake | Warehouse | Lakehouse |
|---|---|---|---|
| Data | Any files | Structured tables | Files + tables |
| ACID | No | Yes | Yes, via Delta |
| Good at | Cheap storage, ML | Fast BI | BI, ML, streaming on one copy |
| Weak at | Writes, rules | Cost, raw data | Needs layout and governance work |

Warehouse behaviour is not free: you manage file layout and access governance.

## Q3. Control plane vs compute plane

The control plane (Databricks account) holds metadata and decides what to run: UI, notebooks, jobs, APIs. The compute plane processes data.

With classic compute, VMs and disks run in your cloud account, so your VPC, private link and encryption keys apply. Serverless compute runs in Databricks' account.

## Q4. Account vs workspace vs metastore

- Account: billing, users, all workspaces.
- Workspace: notebooks, jobs, clusters; what you log into.
- Metastore: Unity Catalog's top container, one per region, shared by workspaces; holds catalogs, schemas and privileges.

## Q5. Which names changed recently?

| Old name | Say this in 2026 |
|---|---|
| Delta Live Tables | Lakeflow pipelines |
| Workflows | Lakeflow Jobs |
| Asset Bundles | Declarative Automation Bundles |
| APPLY CHANGES | AUTO CDC |
| Repos | Git folders |

## Q6. Which compute for which job?

| Compute | Use for | Note |
|---|---|---|
| All-purpose | Interactive notebooks, debugging | Higher DBU rate; never schedule production on it |
| Jobs compute | Scheduled ETL | Starts for the run, stops after |
| Serverless | Jobs, notebooks, pipelines without cluster management | Fast start, fewer Spark knobs |
| SQL warehouse | BI dashboards, analyst SQL | Scales for concurrent SQL users |

All-purpose clusters idle and bill at a higher DBU rate; move scheduled jobs to jobs compute or serverless. Serverless trades some Spark configuration control for no cluster ops and fast startup.

## Q7. Standard vs dedicated access mode

- Standard (earlier shared): many users on one cluster, isolated from each other.
- Dedicated (earlier single user): one user or one group; required for RDD APIs and R.

Access modes exist because Spark was not designed for multi-tenant security, so isolation must be declared.

## Q8. What is Photon?

A vectorised query engine written in C++ that runs inside the Spark engine. It processes column batches in compiled native code, helping scans, joins, aggregations and Delta writes.

It does not help Python UDFs or very short queries; rewrite UDFs as built-in functions first.

## Q9. What is a DBU, and what makes up the bill?

A DBU (Databricks Unit) is a unit of processing capability billed per second; it is a rate, not a currency.

```
Cost (classic)    = DBU rate x DBUs used + cloud VM cost + storage
Cost (serverless) = DBU rate x DBUs used   (VM cost included)
```

On classic compute the VMs and disks appear on your cloud bill; serverless bundles them, so the per-DBU price looks higher. All nodes consume DBUs, and an idle cluster keeps billing until terminated.

## Q10. Your monthly bill jumped 40%. What do you check?

1. Who grew: query `system.billing.usage`, group by job, warehouse and tag.
2. What is wasteful: all-purpose clusters running scheduled jobs, idle clusters without auto-termination.
3. Why: retries, backfills, a job that lost file pruning, or a new heavy query.
4. Fix and prevent: tags on every resource, budget alerts, a monthly cost review.

Diagnose before changing knobs; adding nodes or turning on Photon without measuring is a guess.

## Check yourself

1. What does the transaction log add to a plain data lake?
2. A scheduled job runs Python on an all-purpose cluster. What are two problems?
3. Which plane holds your cloud VMs in classic compute?
4. When does Photon not help, and what do you do instead?
5. What do you check first when the Databricks bill jumps?

<details>
<summary>Answers</summary>

1. It records which files belong to each table version, giving ACID, schema and time travel on object storage.
2. Higher DBU rate and idle time outside the run; move it to jobs compute or serverless.
3. The compute plane, inside your own cloud account, so your VPC and keys apply.
4. Python UDFs and very short queries; replace UDFs with built-ins.
5. Billing usage by job, warehouse and tag, idle or misused all-purpose clusters, and retries or backfills.
</details>
