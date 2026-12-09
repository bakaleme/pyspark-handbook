---
title: Cluster Manager
summary: See how Spark gets machines and memory from Standalone, YARN, Kubernetes or local mode.
minutes: 12
level: Beginner
tags: [spark, architecture, cluster-manager, yarn, kubernetes]
---

## What is it?

A **cluster manager** allocates resources (CPU, memory, machines) to Spark applications.
The driver asks for executors; the cluster manager launches them.

```text
driver → cluster manager → executors
```

Common options: Spark Standalone, Hadoop YARN, Kubernetes, and `local` mode for a single
machine. Mesos was used historically but is no longer a common choice.

On **Databricks Serverless compute** (Databricks Free Edition and Serverless workspaces)
there is no cluster manager for you to configure: Databricks manages clusters automatically
with zero manual cluster creation. That replaces the legacy Community Edition step of
creating and starting a cluster by hand.

## Why do we need it?

A Spark program does not own the cluster. Many applications share it. The cluster manager
decides who gets resources, where executors run, and what happens when a node fails. It also
connects Spark to the rest of the platform: YARN in a Hadoop shop, Kubernetes in a cloud
environment.

## A simple real-world example

A company runs Spark on Kubernetes:

- the driver runs in one pod,
- each executor runs in its own pod,
- the Kubernetes scheduler places pods on nodes with free memory,
- when the job ends, the pods disappear.

The same Spark code also runs in `local[*]` on a laptop for development.

## How it works

1. You submit an application with `spark-submit`.
2. The driver starts, either on your machine (client mode) or inside the cluster (cluster
   mode).
3. The driver registers with the cluster manager.
4. The cluster manager launches executor processes.
5. Executors register with the driver and run tasks.
6. When the app finishes, the resources are released.

```diagram
{"name": "spark-architecture", "caption": "The cluster manager sits between the driver's resource requests and the executors it launches.", "alt": "Driver requesting resources from a cluster manager which launches executors"}
```

**Client mode** runs the driver on the submitting machine. **Cluster mode** runs the driver
inside the cluster, which is better for production because the job survives your laptop
disconnecting.

Spark 4.3 tightens the Kubernetes defaults: `spark.kubernetes.executor.useDriverPodIP=true`
(executors reach the driver by its pod IP) and `allowPrivilegeEscalation=false` on executor
containers. The Spark 4.3 Docker image runs Ubuntu 26.04 with Python 3.14.

## PySpark syntax

The master URL selects the cluster manager:

```python
# local machine
SparkSession.builder.master("local[*]")

# Spark Standalone
SparkSession.builder.master("spark://host:7077")

# YARN
SparkSession.builder.master("yarn")

# Kubernetes
SparkSession.builder.master("k8s://https://cluster:443")

# Spark 4.3 Kubernetes default worth setting explicitly
# .config("spark.kubernetes.executor.useDriverPodIP", "true")  # true by default in 4.3
```

Executor pods also run with `allowPrivilegeEscalation=false` in their container
security context by default in Spark 4.3.

On Databricks Serverless you set none of this: compute is managed for you, so skip the
master URL and cluster sizing entirely.

## Commonly used code

```python
from pyspark.sql import SparkSession

spark = (SparkSession.builder
         .master("local[*]")
         .config("spark.executor.memory", "2g")
         .config("spark.executor.cores", "2")
         .appName("cluster-manager-demo")
         .getOrCreate())
print(spark.sparkContext.master)
print(spark.conf.get("spark.executor.memory"))
```

## Line-by-line explanation

| Line | What it does |
| --- | --- |
| 1 | Imports the session builder. |
| 2 | Blank line before the configuration chain. |
| 3 | Starts the builder and opens a parenthesised chain. |
| 4 | Uses every available local thread as the master. |
| 5 | Requests 2 GB of executor memory. |
| 6 | Requests 2 cores per executor. |
| 7 | Names the application for the UI. |
| 8 | Creates or reuses the session. |
| 9 | Prints the active master URL. |
| 10 | Reads back the memory setting. |

## Sample input

```text
master = local[*]
executor memory = 2g
executor cores = 2
```

## Expected output

```output
local[*]
2g
```

## Common mistakes

- **Using `local[*]` in production**: there is no real cluster or fault tolerance.
- **Requesting more memory than nodes have**: executors stay pending forever.
- **Client mode for long jobs**: the job dies if the submitting machine disconnects.
- **Mixing master URLs**: a stale `master` config overrides your intent.
- **Forgetting dependencies**: executors need the same jars and Python packages.

## Performance tips

- Match executor cores to memory: 4–5 cores per executor is a common starting point.
- Leave one core and some memory for the node's own processes.
- Use dynamic allocation to scale executors with the workload.
- Keep the driver on a reliable node in cluster mode.
- Monitor pending executors in the Spark UI when a job seems stuck.

## Interview questions

1. What does the cluster manager do?
2. What is the difference between client and cluster deploy modes?
3. Which cluster managers does Spark support today?
4. What happens when an executor is lost?
5. Why is `local[*]` useful for development but not production?

## Practice exercises

```quiz
{
  "question": "Which of these is NOT a Spark cluster manager?",
  "options": ["YARN", "Kubernetes", "Standalone", "HDFS"],
  "answer": 3,
  "explanation": "HDFS is a storage system. YARN, Kubernetes and Standalone allocate compute resources."
}
```

```exercise
{
  "title": "Configure a local session",
  "prompt": "Create a session using all local threads with the app name `practice` and print the master.",
  "starter": "from pyspark.sql import SparkSession\n# build the session",
  "solution": "from pyspark.sql import SparkSession\nspark = SparkSession.builder.master(\"local[*]\").appName(\"practice\").getOrCreate()\nprint(spark.sparkContext.master)",
  "explanation": "local[*] uses one thread per core. The master string is read back from the SparkContext."
}
```

## Summary

The cluster manager allocates resources and launches executors. Spark supports Standalone,
YARN, Kubernetes and local mode — and on Databricks Serverless compute, Databricks is the
manager, so you create no cluster at all. Client mode runs the driver outside the cluster;
cluster mode runs it inside. Choose the manager that matches your platform, and size
executors to the nodes you have.

See also [Driver and Executors](driver-and-executors.html) — for what the driver asks the cluster manager to provide.
