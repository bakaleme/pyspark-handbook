# Content conventions (read before writing lessons or cookbook examples)

These rules keep 120+ lessons and 150+ examples consistent and avoid duplicated code.

## Lesson files

Short, teacher-style notes. One idea per lesson. If a section feels like filler, cut it.

- Path: `content/lessons/<module-slug>/<NN>-<slug>.md` with zero-padded numbering.
- Frontmatter keys: `title`, `summary`, `minutes`, `level`, `tags`, optional `video`,
  `videoCaption`, `chapters`. Do not invent extra keys.
- Sections, in order, using these exact `##` headings (and no others):
  `What is it?`, `Example`, `How it works`, `Code`, `Common mistakes`, `Practice`,
  `Summary`.
- `What is it?` — one to three short sentences in plain words. Define the term.
- `Example` — one concrete, real-world situation (two sentences is enough).
- `How it works` — a few short steps or bullets, plus an optional diagram/video slot.
  The video (frontmatter `video:`) is placed here automatically at build time.
- `Code` — one complete runnable example, followed by a `| Line | What it does |` table
  explaining it line by line, and optionally its expected ` ```output ` block. No
  "Sample input" heading: describe the input in one line before the code if needed.
- `Common mistakes` — two to four short, concrete bullets.
- `Practice` — exactly one ` ```quiz ` block and one ` ```exercise ` block.
- `Summary` — one or two sentences the learner can remember.
- Keep it short: at most 500 prose words per lesson (code and tables excluded).
  `python3 scripts/check_lessons.py` enforces the format and length.
- The diagram slot goes directly after `## How it works` (or inside it), as a
  ` ```diagram ` block or a `.concept-figure` HTML figure.
- Never write "TODO", "coming soon", "placeholder", "lorem ipsum" or empty sections.
- Keep the quiz and exercise blocks that already exist (same JSON) when editing a lesson.
  Keep the frontmatter, video and diagram blocks unless something is clearly wrong.

### Line-by-line table

Explain the preceding code block by line number, using a table. Do not re-paste the code:

```markdown
| Line | What it does |
| --- | --- |
| 1 | Builds a SparkSession and names the app. |
```

### Code fences

- ` ```python `, ` ```sql `, ` ```bash `, ` ```json ` for code.
- ` ```output ` for expected output (renders as a labelled output block).
- ` ```quiz ` and ` ```exercise ` take a single JSON object (see below).
- ` ```diagram ` takes `{"name": "<key>", "caption": "...", "alt": "..."}`.

Available diagram names: `spark-architecture`, `lazy-evaluation`, `partitions`, `shuffle`,
`narrow-wide`, `etl-pipeline`, `broadcast-join`, `repartition-coalesce`.
Do not use any other diagram name; write a `.concept-figure` instead.

### Quiz block (single JSON object)

```json
{
  "question": "Which call actually runs a Spark job?",
  "options": ["df.filter(...)", "df.select(...)", "df.count()", "df.withColumn(...)"],
  "answer": 2,
  "explanation": "count() is an action, so it triggers execution."
}
```

### Exercise block (single JSON object)

```json
{
  "title": "Filter orders above 100",
  "prompt": "Return only rows where amount > 100.",
  "starter": "result = df.filter(...)",
  "solution": "from pyspark.sql import functions as F\nresult = df.filter(F.col('amount') > 100)",
  "explanation": "filter() keeps rows where the condition is true."
}
```

## Cookbook examples

- One JS module per category in `content/cookbook/NN-category.js`.
- Default export: `{ category: 'A', name: 'DataFrame Basics', examples: [...] }`.
- Required fields per example: `id`, `title`, `purpose`, `difficulty`, `imports`, `code`,
  `input`, `output`, `explanation`, `useCase`, `tip`. Optional: `skipTest`.
- `id` format: `<letter>-<NNN>` (for example `a-001`), unique across the cookbook.
- `difficulty`: exactly one of `Beginner`, `Intermediate`, `Advanced`, `Interview`.
- **`imports` is the single source of truth for imports.** Write each import on its own line.
  The `code` field must NOT repeat import statements; the test harness prepends `imports`.
- `code` must be complete and runnable assuming `spark` (a SparkSession) already exists.
  Always end by displaying results, e.g. `df.show()` or `print(result)`.
- `input`: sample rows or a small table in text form. `output`: the expected console output.
- `skipTest: true` is allowed only when the example needs an external system
  (a real cluster, a database, a Kafka topic). Add the reason in `tip`.
- Prefer built-in Spark functions over UDFs. Target PySpark 4.3.0 APIs only; do not invent
  functions. Deprecated APIs must be called out in `tip`.

## Shared sample datasets

Use these canonical column names so examples compose:

- **employees**: `id`, `name`, `department`, `salary`, `city`
- **orders**: `order_id`, `customer_id`, `amount`, `status`, `order_date`
- **customers**: `customer_id`, `name`, `city`, `signup_date`
- **transactions**: `txn_id`, `customer_id`, `amount`, `txn_time`, `status`
- **events**: `event_id`, `user_id`, `event_time`, `event_type`

Dates use ISO format (`2024-01-15`), and timestamps ISO with time (`2024-01-15 10:30:00`).
