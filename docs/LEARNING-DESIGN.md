# Learning design: how this platform teaches PySpark

This document is the teaching brief behind the site redesign. It summarises what
research says about how people learn, then shows exactly where each idea shows up in
the product. When a feature decision is unclear, this is the tie-breaker.

## 1. What the research says

### Six strategies with strong evidence

Weinstein, Sumeracki and Madan (2018) summarise six strategies from cognitive
psychology that consistently improve learning. Dunlosky et al. (2013) independently
rated **practice testing** and **distributed (spaced) practice** as the only two
"high utility" techniques out of ten common study methods — rereading and
highlighting were rated low.

| Strategy | What it means | What it is *not* |
| --- | --- | --- |
| **Retrieval practice** | Pulling an answer out of memory strengthens it more than reading it again (Roediger & Karpicke, 2006). | "Reviewing" by rereading notes. |
| **Spaced practice** | The same amount of practice spread over days beats one long block. | Cramming everything once. |
| **Interleaving** | Mixing problem types in one session forces you to choose the right method. | Doing all questions of one type in a row. |
| **Elaboration** | Asking "why does this work?" and explaining it in your own words builds stronger memory. | Copying a definition verbatim. |
| **Concrete examples** | An abstract idea sticks when it is first met in a real situation. | Starting with jargon and definitions. |
| **Dual coding** | Pairing words with pictures/diagrams helps far more than words alone (Paivio; Mayer's multimedia principles). | Decorative images that distract. |

### Cognitive load, chunking and scaffolding

- Working memory is small (Sweller's cognitive load theory). Long, dense pages
  overload it. **Chunk** content into small lessons, one idea each, and make the
  structure visible so learners know where they are.
- **Worked examples** (Sweller & Cooper, 1985): beginners learn more from a fully
  worked solution followed by a similar problem than from problem-solving alone.
  The support should fade as skill grows (scaffolding).
- **Mastery learning** (Bloom, 1984): learners learn best when they move on only
  after they have demonstrated understanding, with immediate corrective feedback.
- **Immediate feedback** (Hattie; Roediger & Butler, 2011) corrects errors before
  they become habits; an explanation of *why* an answer is wrong matters more than
  the verdict.
- **Self-explanation** (Chi et al., 1994): asking learners to explain a step in
  their own words deepens understanding.
- **Desirable difficulties** (Bjork): learning that feels slightly hard —
  recalling, mixing topics, spacing — produces better long-term retention than
  learning that feels easy.

### Implications for a PySpark course

1. Reading about `broadcast()` is not enough; the learner must **predict** what
   happens, try it, and explain why.
2. 121 lessons must not read as a wall of 121 links. Group them into a small
   number of **stages** with clear outcomes ("by the end of this stage you can…").
3. Every lesson should follow a predictable, low-load loop:
   **idea → see it → build it → practise → remember**.
4. Quizzing should not live only at the bottom of a lesson. It must be
   **re-enterable, mixed and spaced** — a dedicated review hub.
5. Diagrams and videos must sit *next to the explanation* they illustrate, not on
   a separate page.

## 2. How the platform implements this

### A guided path: five stages instead of thirteen loose modules

The 13 original modules are grouped into five stages, each with a description and
three learning outcomes. The stage shows **why** it exists before listing lessons.

| Stage | Modules | Outcome (what the learner can do) |
| --- | --- | --- |
| 1 · Foundations | Python Basics, DE Basics | Write the Python you need and describe where Spark fits. |
| 2 · How Spark works | Spark Architecture | Explain what happens when a Spark job runs, from action to task. |
| 3 · Everyday PySpark | Fundamentals, DataFrame Ops, Joins & Aggregations | Read, transform, join and summarise real datasets. |
| 4 · Real data at scale | Window Functions, Reading & Writing, Performance, Advanced | Handle files, windows, streaming and make jobs faster. |
| 5 · Job ready | Production DE, Interview Prep, Projects | Build production pipelines and answer interview questions. |

Where it shows up: the home page path, the `path.html` course map, the sidebar
(stages contain modules), and every lesson header ("Stage 2 · How Spark works").

### The lesson loop (low cognitive load, one idea per lesson)

Every lesson page is organised into the same four phases, visible as numbered
labels so a learner always knows where they are:

1. **Understand the idea** — What is it? / Example.
2. **See how it works** — How it works, with a diagram or video inline.
3. **Write the code** — Code: one complete worked example with a line-by-line
   table and its expected output.
4. **Make it stick** — Common mistakes, Practice (quiz + exercise), Summary.

This is the **chunking + scaffolding + worked-example** pattern: concrete first,
then abstract, then a fully worked example, then independent practice.

### Retrieval practice: "Check yourself" plus a Review hub

- Every lesson already ends with a **Check yourself** quiz inspired by the lesson
  and a coding exercise with a hidden solution.
- New: **Practice & review** (`review.html`) collects all 121 questions from the
  course into one quiz runner. Learners choose a scope (whole course or one
  stage/module), answer 5, 10 or 20 questions, get **immediate feedback with an
  explanation**, see their score, and can **retry the questions they missed**.
  A live stats band shows coverage, correct answers and questions to review;
  each stage card shows quiz mastery. The runner supports keyboard answers
  (1–4 / A–D) and Enter to continue.
- **Coding exercises** (`exercises.html`) gathers the 121 hands-on tasks from the
  lessons by stage: prompt, starter code, and a solution with an explanation.
- The runner **interleaves** questions across lessons and modules (mixed practice)
  instead of serving them in lesson order.
- Missed questions are remembered locally and surfaced as "Review these next".

### Dual coding: visuals where the idea lives

- 23 custom animated videos (each with burned-in captions and a WebVTT caption track)
  and 8 interactive step diagrams stay embedded in the lessons beside the explanation
  they illustrate. New explainers cover narrow vs wide transformations, predicate
  pushdown, cache vs persist and Structured Streaming.
- New diagrams on the home page and the stage cards make the learning path itself
  visual (the "learning loop" and the "stage map").

### Immediate feedback and mastery

- Quizzes explain *why* an answer is right or wrong; learners can retry.
- Each lesson and module shows completion; stage progress bars fill as lessons
  are marked complete.
- "Mark complete and continue" moves straight to the next lesson, so a session
  ends on a clear next step (Zeigarnik / progress principle).

### Spaced practice and interleaving across sessions

- The home page surfaces **Continue** (last visited lesson).
- The Review hub mixes questions from different stages and remembers past
  attempts, making it natural to come back for a 5-minute mixed quiz.
- The 5-stage path gives a natural schedule: one stage per session.

## 3. Design rules that follow

These rules govern new pages and edits:

1. **One idea per lesson.** If a lesson needs two "What is it?" sentences, it may
   be two lessons.
2. **Concrete before abstract.** Real-world example before formal syntax.
3. **No wall of text.** Short paragraphs, tables, lists, a diagram or video.
4. **Every lesson ends with a check.** One quiz question, one exercise, one
   summary. No exceptions.
5. **Every screen tells the learner what to do next.** One primary action per page
   (start / continue / mark complete / next lesson).
6. **Never overwhelm.** Secondary material (cheat sheet, glossary, interview
   questions) is linked, not dumped on the main path.
7. **Progress is always visible** but never punished: no streaks, no red "failed"
   shame; completion is a quiet checkmark.
8. **Plain English.** Under 20 words per sentence where possible; define every
   term the first time it is used.

## 4. Sources

- Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T.
  (2013). Improving students' learning with effective learning techniques:
  Promising directions from cognitive and educational psychology.
  *Psychological Science in the Public Interest, 14*(1), 4–58.
- Weinstein, Y., Sumeracki, M., & Madan, C. R. (2018). Teaching the science of
  learning. *Cognitive Research: Principles and Implications, 3*(2).
- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking
  memory tests improves long-term retention. *Psychological Science, 17*(3).
- Sweller, J. (1988). Cognitive load during problem solving: Effects on learning.
  *Cognitive Science, 12*(2).
- Sweller, J., & Cooper, G. A. (1985). The use of worked examples as a substitute
  for problem solving in learning algebra. *Cognition and Instruction, 2*(1).
- Chi, M. T. H., de Leeuw, N., Chiu, M.-H., & LaVancher, C. (1994). Eliciting
  self-explanations improves understanding. *Cognitive Science, 18*(3).
- Bloom, B. S. (1984). The 2 sigma problem: The search for methods of group
  instruction as effective as one-to-one tutoring. *Educational Researcher, 13*(6).
- Bjork, R. A. (1994). Memory and metamemory considerations in the training of
  human beings. In *Metacognition: Knowing about Knowing*.
- Mayer, R. E. (2009). *Multimedia Learning* (2nd ed.). Cambridge University Press.
- The Learning Scientists — six strategies for effective learning:
  <https://www.learningscientists.org/downloadable-materials>
