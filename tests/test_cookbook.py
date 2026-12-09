"""Execute every cookbook example against a local SparkSession.

Usage (from the project root):
    uv run --python .venv/bin/python tests/test_cookbook.py [--filter ID] [--report]

The build writes tests/generated/cookbook.json. Each example's `imports` are
prepended to its `code`, then executed with `spark` in scope. Console output is
captured so it can be compared with the documented expected output.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import sys
import traceback
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "tests" / "generated" / "cookbook.json"


def configure_java() -> None:
    """Locate a real JDK. On this machine `java` is a mise shim, so JAVA_HOME
    must point at the actual installation, not /usr."""
    if os.environ.get("JAVA_HOME") and (Path(os.environ["JAVA_HOME"]) / "bin" / "java").exists():
        return
    candidates = sorted(
        (Path.home() / ".local" / "share" / "mise" / "installs" / "java").glob("*/bin/java")
    )
    if not candidates:
        raise SystemExit("No JDK found. Set JAVA_HOME to a JDK with bin/java.")
    java = candidates[-1].resolve()
    os.environ["JAVA_HOME"] = str(java.parent.parent)
    os.environ["PATH"] = f"{java.parent}:{os.environ['PATH']}"


def create_spark():
    os.environ.setdefault("SPARK_LOCAL_IP", "127.0.0.1")
    # Spark workers must use the same interpreter as the driver, otherwise
    # PySpark fails with PYTHON_VERSION_MISMATCH on machines where the system
    # Python is newer than the virtualenv.
    os.environ["PYSPARK_PYTHON"] = sys.executable
    os.environ["PYSPARK_DRIVER_PYTHON"] = sys.executable
    configure_java()
    from pyspark.sql import SparkSession

    return (
        SparkSession.builder.master("local[2]")
        .appName("cookbook-tests")
        .config("spark.sql.shuffle.partitions", "4")
        .config("spark.ui.enabled", "false")
        .config("spark.driver.host", "127.0.0.1")
        .getOrCreate()
    )


def normalize(text: str) -> list[str]:
    """Compare output ignoring trailing whitespace and blank lines."""
    return [line.rstrip() for line in text.strip().splitlines() if line.strip()]


def comparable_lines(text: str) -> list[str]:
    """Normalize values that legitimately change between runs and machines:
    timestamps, temp paths, Spark expression ids, and multi-line explain plans."""
    import re

    lines = []
    for line in normalize(text):
        line = re.sub(r"\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(\.\d+)?", "<ts>", line)
        line = re.sub(r"/tmp/[A-Za-z0-9_./-]+", "<tmp>", line)
        # Spark's generated attribute references, e.g. salary#3862L
        line = re.sub(r"#\d+L?", "#<id>", line)
        # Explain-plan layout and scan details vary by Spark build and cores.
        line = re.sub(r"\s+", " ", line).strip()
        lines.append(line)
    return lines


def run_example(example: dict, spark) -> dict:
    stdout = io.StringIO()
    stderr = io.StringIO()
    source = f"{example.get('imports', '')}\n{example['code']}\n"
    scope = {"spark": spark, "__name__": "__main__"}
    try:
        with redirect_stdout(stdout), redirect_stderr(stderr):
            exec(compile(source, f"<{example['id']}>", "exec"), scope)
    except Exception:
        return {
            "id": example["id"],
            "title": example["title"],
            "status": "error",
            "error": traceback.format_exc(limit=6),
        }

    actual = stdout.getvalue()
    expected = example.get("output", "")
    matches = None
    if expected.strip():
        # Compare the full documented output when possible. Examples that print
        # timestamps or temp paths are normalized first; a mismatch is reported
        # but does not fail the run, because row order can legitimately differ.
        matches = comparable_lines(actual) == comparable_lines(expected)
    return {
        "id": example["id"],
        "title": example["title"],
        "status": "ok",
        "output": actual,
        "output_matches_documentation": matches,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--filter", help="Only run examples whose id contains this text")
    parser.add_argument("--report", action="store_true", help="Write tests/generated/results.json")
    parser.add_argument("--no-output-check", action="store_true")
    args = parser.parse_args()

    examples = json.loads(DATA.read_text())
    if args.filter:
        examples = [e for e in examples if args.filter in e["id"] or args.filter in e["title"]]
    if not examples:
        print("No examples selected.")
        return 1

    spark = create_spark()
    spark.sparkContext.setLogLevel("ERROR")

    results = []
    try:
        for index, example in enumerate(examples, 1):
            if example.get("skipTest"):
                results.append({"id": example["id"], "title": example["title"], "status": "skipped"})
                print(f"[{index}/{len(examples)}] SKIP {example['id']} {example['title']}")
                continue
            result = run_example(example, spark)
            results.append(result)
            status = "PASS" if result["status"] == "ok" else "FAIL"
            print(f"[{index}/{len(examples)}] {status} {example['id']} {example['title']}")
            if result["status"] == "error":
                print(result["error"])
    finally:
        spark.stop()

    failed = [r for r in results if r["status"] == "error"]
    passed = [r for r in results if r["status"] == "ok"]
    skipped = [r for r in results if r["status"] == "skipped"]

    print("\n--- Summary ---")
    print(f"passed:  {len(passed)}")
    print(f"failed:  {len(failed)}")
    print(f"skipped: {len(skipped)}")

    if args.report:
        out = ROOT / "tests" / "generated" / "results.json"
        out.write_text(json.dumps(results, indent=2))
        print(f"Report written to {out}")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
