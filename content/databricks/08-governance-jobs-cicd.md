# Module 8 — Governance, jobs, CI/CD and testing

## Q70. What is the Unity Catalog object model?

Unity Catalog uses a three-level namespace, `catalog.schema.object`. A metastore per region holds catalogs; a catalog is an environment or domain; a schema groups related objects; objects are tables, views, volumes, functions and models. Files that are not tables live in volumes, such as `/Volumes/prod/raw/landing`.

## Q71. A user has SELECT on a table but still gets "permission denied". Why?

Privileges inherit downwards, but access requires the path: the user also needs `USE CATALOG` on the catalog and `USE SCHEMA` on the schema. `SELECT` granted on a schema covers current and future tables, which is why schema-level grants are preferred.

```sql
GRANT USE CATALOG ON CATALOG prod TO `analysts`;
GRANT USE SCHEMA ON SCHEMA prod.sales TO `analysts`;
GRANT SELECT ON TABLE prod.sales.orders TO `analysts`;
```

## Q72. How do you hide PII from one team but not another?

| Need | Use |
|---|---|
| Hide a column value | Column mask |
| Hide rows, such as other regions | Row filter |
| Same rule across hundreds of tables | ABAC policy on a governed tag |

```sql
CREATE FUNCTION mask_email(e STRING) RETURNS STRING
  RETURN IF(is_account_group_member('pii_readers'), e, '***');
ALTER TABLE prod.sales.customers ALTER COLUMN email SET MASK mask_email;
```

A mask keeps one table and one source of truth, enforced by the platform.

## Q73. Credential vs external location

- A storage credential is the cloud identity (IAM role or managed identity) that lets Databricks access storage.
- An external location is a path plus the credential allowed to access it.

Users are granted on the location, never the credential; secrets stay in the platform.

## Q74. What does lineage give you?

Table- and column-level tracking from source to dashboard, captured from executed queries. It supports impact analysis before dropping a column, debugging a wrong number back to its source, and audit and provenance.

## Q75. What can Lakeflow Jobs do beyond a cron schedule?

- Triggers: schedule, file arrival, table update, continuous.
- Task types: notebook, Python, SQL, pipeline, dbt.
- Control flow: if/else, for-each, retries, parameters and task values passed between tasks.

A cron only knows time; jobs react to data, branch on quality and fan out over a list.

## Q76. Task 7 of 9 failed. Rerun everything?

No. Repair run reruns the failed task and the tasks after it and keeps successful results. That is safe only when tasks are idempotent; otherwise a rerun can double-write. A full rerun is safer when side effects are uncertain or earlier tasks had partial writes.

## Q77. Lakeflow Jobs or Airflow?

- Lakeflow Jobs when work is mostly inside Databricks: nothing extra to host, native triggers and monitoring.
- Airflow when coordinating many external systems on an existing Airflow deployment.
- Both is common: Airflow triggers a Databricks job for the Databricks part.

Pick by where most tasks live.

## Q78. How do you deploy to production?

With Declarative Automation Bundles (earlier Asset Bundles): jobs, pipelines and code are defined in YAML, kept in Git and deployed by CI.

```yaml
bundle:
  name: orders_etl
targets:
  dev:
    mode: development
  prod:
    mode: production
```

```
databricks bundle validate
databricks bundle deploy -t dev
databricks bundle run orders_job
# from CI after review:
databricks bundle deploy -t prod
```

Code and YAML go through PR review, CI validates, deploys to dev, tests run, then CI deploys to prod. `mode: development` prefixes resources so dev does not collide with prod.

## Q79. Someone edited a production job in the UI and the next deploy wiped it. Fix the process.

That is expected: Git is the source of truth. Remove edit rights on production jobs, giving view or run access only; deploy as a service principal from CI with PR review; put the lost change in YAML. This is a permissions and process problem.

## Q80. What do you test before a merge?

- Unit tests on transformation functions over a tiny DataFrame, a few rows with a null and a duplicate.
- Integration: run the job in dev on a sample and compare counts and totals.
- Idempotency: run twice and check nothing doubles.

Keep transformations in Python functions so they can be unit-tested.

## Check yourself

1. A user has `SELECT` on a schema but not the catalog. What error do they get?
2. Which control hides rows of other regions from a regional analyst?
3. Why is repair run safe only for idempotent tasks?
4. What are the steps from PR to production in a bundle workflow?
5. Why was the UI edit a process problem, not a tool problem?

<details>
<summary>Answers</summary>

1. Permission denied; they still need `USE CATALOG` and `USE SCHEMA` on the parents.
2. A row filter.
3. It re-executes the failed task and downstream tasks; non-idempotent tasks would duplicate writes.
4. CI validates and deploys to dev, tests run, then CI deploys to prod as a service principal after review.
5. Production allowed manual edits outside Git; the fix is permissions, service-principal deploys and PR review.
</details>
