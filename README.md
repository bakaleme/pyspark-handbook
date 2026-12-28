# PySpark Handbook

A free, static-site course that takes you from zero Spark knowledge to job-ready data engineering with **Apache Spark 4.3.0**, **Python 3.14**, and **Databricks Free Edition** (Unity Catalog and Serverless compute).

**Live site:** <https://bakaleme.github.io/pyspark-handbook/>

## What's inside

| Area | Details |
| --- | --- |
| Learning path | **5 stages** group the 13 modules into a guided journey, each with clear outcomes — see `path.html` |
| Curriculum | 13 modules, 121 lessons — in learning order, each with a quiz and a coding exercise |
| Lesson format | Short lessons: **What is it? → Example → How it works → Code → Common mistakes → Practice → Summary**, with a diagram or video, a quiz and an exercise |
| Cookbook | 199 Spark-4.3-executed examples across Categories A–N, searchable and filterable by category and difficulty |
| Videos | 23 custom animated fframes videos, with burned-in captions, WebVTT caption tracks, chapter scrubbing and Mediabunny thumbnails |
| Glossary | 69 terms, explained in plain English |
| Cheat sheet | 1 page with the functions and patterns you reach for most |
| Projects | 6 end-to-end projects, from CSV-to-Parquet ETL to a production-style ETL pipeline |
| Practice & review | `review.html` — a shuffled, interleaved quiz of all 121 questions with live mastery stats, keyboard controls, instant feedback and “review these next” |
| Coding exercises | `exercises.html` — all 121 lesson exercises grouped by stage, with starter code, solutions and explanations |
| Databricks guide | `databricks.html` — 100 Databricks interview questions with answers, in 10 modules plus flashcards, in `content/databricks/` |
| Features | Client-side search, progress, bookmarks, quizzes, and dark & light themes — no backend, no login |

## Learning design

The site is built on evidence-based teaching methods — retrieval practice, spaced
practice, interleaving, worked examples, dual coding and cognitive-load-aware
chunking. See [`docs/LEARNING-DESIGN.md`](docs/LEARNING-DESIGN.md) for the research
summary and exactly where each method shows up.

## Databricks interview guide

A separate section of the site: **100 Databricks interview questions with answers**
(based on the deck by Shrey Gupta / PrepNPlaced), rewritten as short notes in 10 modules,
with a coding round, scenario questions, rapid-fire answers and flashcards. Source lives in
`content/databricks/`; check it with `python3 scripts/check_databricks.py`.

## Curriculum

The 13 modules are grouped into five stages (the learning path):

1. **Foundations** — Python Basics, Data Engineering Basics
2. **How Spark works** — Spark Architecture
3. **Everyday PySpark** — PySpark Fundamentals, DataFrame Operations, Joins and Aggregations
4. **Real data at scale** — Window Functions, Reading and Writing Data, Performance Optimization, Advanced PySpark
5. **Job ready** — Production Data Engineering, Interview Preparation, Real-World Projects

The modules in order:

1. Python Basics
2. Data Engineering Basics
3. Spark Architecture
4. PySpark Fundamentals
5. DataFrame Operations
6. Joins and Aggregations
7. Window Functions
8. Reading and Writing Data
9. Performance Optimization
10. Advanced PySpark
11. Production Data Engineering
12. Interview Preparation
13. Real-World Projects

## Run it locally

```bash
bun install && bun build.js && bun serve.js
```

Then open <http://localhost:4321>. The build generates the static site into `dist/`;
progress and bookmarks are stored only in your browser.

## Test

```bash
bun test                                      # site build, content, and link integrity
python3 scripts/check_lessons.py              # lesson format + length
python3 scripts/check_databricks.py           # Databricks guide format + length
uv run python tests/test_cookbook.py          # execute every cookbook example on Spark 4.3.0
```

The Python harness pins Python 3.14 (via `.python-version` and `pyproject.toml`) and
`pyspark==4.3.0`. Set up its environment once with `uv sync`; a JDK is also required
(Java 17 or newer).

## Deploy to GitHub Pages

The repo includes `.github/workflows/deploy.yml`, which builds the site with Bun,
runs `bun test`, and publishes `dist/` on every push to `main`.

1. Push this repository to GitHub (branch `main`).
2. In the repo, go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.

The site then publishes at <https://bakaleme.github.io/pyspark-handbook/>.
All asset and search links are relative, and the build emits `dist/.nojekyll`, so it
works from a project subpath without extra configuration.

## Tech & credits

- [Bun](https://bun.sh) — build, bundle, serve, and test (`build.js`, `serve.js`)
- [Marked](https://marked.js.org) and [Shiki](https://shiki.style) — Markdown rendering and syntax highlighting at build time
- [MiniSearch](https://github.com/lucaong/minisearch) — client-side search
- [Mediabunny](https://mediabunny.dev) — video thumbnails in the browser
- [fframes](https://github.com/dmtrKovalenko/fframes) — animated explainer videos (see `videos/README.md`)
- [Apache Spark 4.3.0](https://spark.apache.org/docs/latest/) / PySpark 4.3.0 — the platform taught, and used to execute every cookbook example

## License

[MIT](LICENSE) — Copyright (c) 2026 PySpark Handbook contributors.
