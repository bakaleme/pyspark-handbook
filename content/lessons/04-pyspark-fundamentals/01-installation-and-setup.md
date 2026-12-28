---
title: Installation and Setup
summary: Install PySpark 4.3.0, check Java, and run your first local Spark script.
minutes: 12
level: Beginner
tags: [setup, pyspark, environment]
---

## What is it?

**PySpark** is the Python API for Apache Spark. Setting it up means having three things on one machine: Python 3.11–3.14 (3.14 is recommended), a Java runtime (Java 17 or 21+, with 26/27 supported), and the `pyspark` package installed with `pip` or `uv`.

## Example

A new data engineer sets up their laptop before touching the cluster. They install Python dependencies, check `java -version`, and run a tiny script that starts Spark and prints a table.

## How it works

```diagram
{"name": "spark-architecture", "caption": "Local mode keeps the same driver/executor model, just inside one JVM.", "alt": "Driver talks to executors; in local mode both run in one process"}
```

1. Python starts your script.
2. The `pyspark` package launches a JVM and creates a **driver**.
3. The driver builds a **SparkSession**.
4. In **local mode**, the driver and executor share that one JVM, using threads.

The cluster is simulated, but the API is identical. Code that runs locally can run on a real cluster without changes, as long as you do not hard-code local paths. You can also skip setup with the zero-setup [Databricks Free Edition and Notebooks](databricks-free-edition-and-notebooks.html).

Install with `uv python pin 3.14` then `uv add pyspark==4.3.0`, or `pip install pyspark==4.3.0`. For repeated local runs, Spark 4.3 offers the opt-in `SPARK_LOCAL_CONNECT_REUSE=1` to reuse a local Connect server.

## Code

```python
from pyspark.sql import SparkSession

spark = (
    SparkSession.builder
    .appName("setup-check")
    .master("local[*]")
    .getOrCreate()
)
print("Spark version:", spark.version)
data = [(1, "Ada", "Engineering", 120000), (2, "Bola", "Sales", 90000)]
df = spark.createDataFrame(data, ["id", "name", "department", "salary"])
df.show()
spark.stop()
```

| Line | What it does |
| --- | --- |
| 1 | Imports the `SparkSession` class, the entry point to DataFrames. |
| 3 | Starts a parenthesized expression, so the chain can span several lines. |
| 4 | Selects the session builder. |
| 5 | Names the application, which appears in logs and the Spark UI. |
| 6 | Runs in local mode and uses every core. |
| 7 | Returns an existing session or creates a new one. |
| 8 | Closes the parenthesized expression. |
| 9 | Prints the Spark version, for example `4.3.0`. |
| 10 | Defines two rows as Python tuples. |
| 11 | Converts the tuples into a DataFrame with named columns. |
| 12 | Prints the DataFrame as a table (an action that runs a job). |
| 13 | Shuts down the session and frees the JVM resources. |

Expected output:

```output
Spark version: 4.3.0
+---+----+-----------+------+
| id|name| department|salary|
+---+----+-----------+------+
|  1| Ada|Engineering|120000|
|  2|Bola|      Sales| 90000|
+---+----+-----------+------+
```

## Common mistakes

- **Installing into one Python but running another.** Check which package is used with `python -c "import pyspark; print(pyspark.__file__)"`.
- **Java missing, too old, or `JAVA_HOME` unset.** Run `java -version` first; `JAVA_HOME` points at the JDK folder, not `bin`.
- **Using Python 3.10.** PySpark 4.3.0 dropped 3.10 (`SPARK-56889`); use 3.11–3.14 and NumPy >= 1.23.2.
- **Forgetting `spark.stop()`** in scripts that create many sessions, or using `local[*]` in production.

## Practice

```quiz
{
  "question": "What does master(\"local[*]\") request?",
  "options": ["A cluster with one worker", "A local JVM using all available cores", "A session with no executor", "Remote mode on port *"],
  "answer": 1,
  "explanation": "local[*] runs Spark in one JVM and uses all available cores. local[2] would use exactly two."
}
```

```exercise
{
  "title": "Start a minimal session",
  "prompt": "Create a SparkSession named \"my-app\" in local mode with one core, print its master URL, then stop it.",
  "starter": "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    # add appName and master here\n    .getOrCreate()\n)\n",
  "solution": "from pyspark.sql import SparkSession\n\nspark = (\n    SparkSession.builder\n    .appName(\"my-app\")\n    .master(\"local[1]\")\n    .getOrCreate()\n)\nprint(spark.sparkContext.master)\nspark.stop()",
  "explanation": "appName() labels the application and master() selects local mode. sparkContext.master returns the URL, here local[1]."
}
```

## Summary

PySpark 4.3.0 needs Python 3.11–3.14 (3.14 recommended), Java 17 or 21+ (26/27 supported), and the `pyspark` package. Install once, verify with a tiny local script, and reuse the session; for a browser path, see [Databricks Free Edition and Notebooks](databricks-free-edition-and-notebooks.html).
