---
title: Cluster Manager
summary: See how Spark gets machines and memory from Standalone, YARN, Kubernetes or local mode.
minutes: 12
level: Beginner
tags: [spark, architecture, cluster-manager, yarn, kubernetes]
---

## What is it?

A **cluster manager** allocates resources such as CPU, memory and machines to Spark applications. The driver asks for executors; the cluster manager launches them. Common choices are Spark Standalone, Hadoop YARN, Kubernetes and `local` mode. On Databricks Serverless, there is no cluster to configure; Databricks manages compute for you.

## Example

A company runs Spark on Kubernetes. The driver runs in one pod, each executor in its own pod, and Kubernetes places pods on nodes with free memory. The same code runs in `local[*]` on a laptop for development.

## How it works

```diagram
{"name": "spark-architecture", "caption": "The cluster manager sits between the driver's resource requests and the executors it launches.", "alt": "Driver requesting resources from a cluster manager which launches executors"}
```

1. You submit an application with `spark-submit`.
2. The driver starts and registers with the cluster manager.
3. The cluster manager launches executor processes.
4. Executors register with the driver and run tasks.
5. When the app finishes, the resources are released.

**Client mode** runs the driver on the submitting machine. **Cluster mode** runs the driver inside the cluster, so the job survives your laptop disconnecting.

In Spark 4.3, Kubernetes executor pods reach the driver by its pod IP by default (`spark.kubernetes.executor.useDriverPodIP=true`) and run with `allowPrivilegeEscalation=false`.

## Code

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

| Line | What it does |
| --- | --- |
| 1 | Imports the session builder. |
| 3-8 | Builds a session with all local threads, 2 GB executor memory and 2 cores per executor. |
| 9 | Prints the active master URL. |
| 10 | Reads back the memory setting. |

Expected output:

```output
local[*]
2g
```

## Common mistakes

- **Using `local[*]` in production.** There is no real cluster or fault tolerance.
- **Requesting more memory than nodes have.** Executors stay pending forever.
- **Client mode for long jobs.** The job dies if the submitting machine disconnects.
- **Forgetting dependencies.** Executors need the same jars and Python packages.

## Practice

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

The cluster manager allocates resources and launches executors. Choose the manager that matches your platform, and remember that client mode runs the driver outside the cluster while cluster mode runs it inside.

See also [Driver and Executors](driver-and-executors.html) — for what the driver asks the cluster manager to provide.
