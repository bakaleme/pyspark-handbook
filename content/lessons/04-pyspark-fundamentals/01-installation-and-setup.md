---
title: Installation and Setup
summary: Install PySpark 4.3.0, check Java, and run your first local Spark script.
minutes: 12
level: Beginner
tags: [setup, pyspark, environment]
---

## What is it?

**PySpark** is the Python API for Apache Spark. Setting it up means having three things on one machine:

1. Python 3.11–3.14 (PySpark 4.3.0 dropped Python 3.10 support — `SPARK-56889`; Python 3.14 is the latest supported release, so it is the recommended choice; NumPy >= 1.23.2 is also required).
2. A Java runtime — Java 17 or 21+, with Java 26/27 supported (the JVM that Spark itself runs on).
3. The `pyspark` package, installed with `pip` or `uv`.

Once those are in place, a Python script can start a **SparkSession** and work with DataFrames.

You have **two ways to learn** in this course. You can install locally (the steps below), or skip setup entirely with the zero-setup **Databricks Free Edition** — Serverless compute, Unity Catalog, and Databricks Runtime 19 on Spark 4.3.0; see [Databricks Free Edition and Notebooks](databricks-free-edition-and-notebooks.html). For local runs, Spark 4.3 also offers `SPARK_LOCAL_CONNECT_REUSE=1`, an opt-in that reuses a local Spark Connect server for faster repeated runs instead of paying full session startup every time.

## Why do we need it?

Spark is written in Scala and runs on the Java Virtual Machine. PySpark is a bridge: your Python code talks to that JVM. Without Java, PySpark cannot start. Without the `pyspark` package, Python does not know how to talk to Spark.

Getting the environment right once saves hours of confusing errors later, such as `JAVA_HOME is not set` or a version mismatch between two Python installations.

## A simple real-world example

A new data engineer joins a team. Before touching the cluster, they set up their laptop:

- install Python dependencies with `uv` or `pip`,
- confirm `java -version` works,
- run a tiny script that starts Spark and prints a table.

If that works, their machine is ready for the rest of the course.

## How it works

```diagram
{"name": "spark-architecture", "caption": "Local mode keeps the same driver/executor model, just inside one JVM.", "alt": "Driver talks to executors; in local mode both run in one process"}
```

When you run a PySpark program:

1. Python starts your script.
2. The `pyspark` package launches a JVM and creates a **driver**.
3. The driver builds a **SparkSession**.
4. In **local mode**, the driver and the executor share that one JVM, using threads.


The cluster is simulated but the API is identical. Code that runs locally can run on a real cluster without changes, as long as you do not hard-code local paths.

## PySpark syntax

Install and check from a terminal:

```bash
# With uv (recommended in this course): pin Python 3.14, the latest
# release PySpark 4.3.0 supports (3.11-3.14; 3.10 was dropped)
uv python pin 3.14
uv add pyspark==4.3.0
uv run python app.py     # run your script inside the pinned environment

# Or with pip (in a Python 3.11-3.14 environment)
pip install pyspark==4.3.0

python --version   # 3.11-3.14, with 3.14 recommended: 4.3.0 dropped Python 3.10 (SPARK-56889)
java -version      # 17 or 21+, with 26/27 supported
python -c "import pyspark; print(pyspark.__version__)"
# Optional (Spark 4.3): reuse a local Connect server across repeated runs
export SPARK_LOCAL_CONNECT_REUSE=1
```

A minimal session in Python:

```python
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("my-app").master("local[*]").getOrCreate()
```

`local[*]` means "run locally and use all available cores". `local[2]` uses exactly two.

## Commonly used code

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

## Line-by-line explanation

Blank lines are not listed.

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

## Sample input

```text
data = [
    (1, "Ada", "Engineering", 120000),
    (2, "Bola", "Sales", 90000),
]
column names = ["id", "name", "department", "salary"]
```

## Expected output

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

- **Installing into one Python but running another.** Check with `python -c "import pyspark; print(pyspark.__file__)"`.
- **Java missing or too old.** Run `java -version` before blaming Spark.
- **`JAVA_HOME` not set.** Some systems need it to point at the JDK folder, not the `bin` folder.
- **Using the `pyspark` shell instead of your project environment.** Your editors and tests will not see packages installed elsewhere.
- **Using Python 3.10.** PySpark 4.3.0 dropped 3.10 (`SPARK-56889`); use Python 3.11–3.14 — 3.14 is recommended (`uv python pin 3.14`) — and NumPy >= 1.23.2.
- **Forgetting `spark.stop()`** in scripts that create many sessions.
- **Using `local[*]` in production.** Local mode is for learning and tests.

## Performance tips

- Use one long-lived SparkSession per application; creating sessions repeatedly is slow.
- In local mode, `local[*]` uses every core, which can make benchmarks noisy. Use `local[2]` when you want repeatable results.
- Set driver memory for large local jobs, for example `spark = SparkSession.builder.config("spark.driver.memory", "4g")`.
- Never measure real cluster performance in local mode: there is no network shuffle or disk spill across machines.
- For repeated local scripts, set `SPARK_LOCAL_CONNECT_REUSE=1` before starting Python: Spark 4.3 reuses a local Spark Connect server, so short reruns start faster. It is opt-in — it does not change production behaviour.

## Interview questions

1. Why does PySpark need Java if you only write Python?
2. What does `master("local[*]")` mean?
3. What is the difference between the driver and an executor in local mode?
4. What does `getOrCreate()` do?
5. How do you check the Spark version at runtime?
6. Which Python and Java versions does PySpark 4.3.0 require, and what replaced Databricks Community Edition for zero-setup learning?

## Practice exercises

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

PySpark 4.3.0 needs Python 3.11–3.14 (3.14 recommended — pin it with `uv python pin 3.14`, then `uv add pyspark==4.3.0` and `uv run python app.py`; 3.10 was dropped), Java 17/21+ (26/27 supported), and the `pyspark` package. A local SparkSession gives you the full DataFrame API on one machine — or use the zero-setup Databricks Free Edition (Serverless, Unity Catalog, Databricks Runtime 19). Install once, verify with a tiny script, and reuse the session; locally, `SPARK_LOCAL_CONNECT_REUSE=1` makes repeated runs start faster.
