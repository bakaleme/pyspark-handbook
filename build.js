// Static site generator for the PySpark learning platform.
// Run with: bun build.js
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { curriculum, stages, site } from './content/curriculum.js';
import { createMarkdownRenderer, escapeHtml, parseFrontmatter, slugify } from './lib/markdown.js';
import { createComponents } from './lib/components.js';
import { createCodeHighlighter } from './lib/highlight.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// First 10 hex chars of sha256(css + app.js + course-data.js + practice-data.js
// + search-index.js). Set in build() before any page renders; renderLayout
// refuses to render without it so pages never ship with an unversioned URL.
let ASSET_VERSION = '';
const SRC = path.join(ROOT, 'src');
const CONTENT = path.join(ROOT, 'content');
const DIST = path.join(ROOT, 'dist');

// The four phases every lesson follows. Each phase starts at a known `##`
// heading; build injects a numbered banner before it so learners can see the
// arc of the lesson (understand -> see -> build -> make it stick).
const LESSON_PHASES = [
  {
    id: 'understand',
    number: 1,
    title: 'Understand the idea',
    hint: 'What it is, why it matters and a real example',
    start: 'what-is-it',
  },
  {
    id: 'see',
    number: 2,
    title: 'See how it works',
    hint: 'The mental model, with a diagram or animation',
    start: 'how-it-works',
  },
  {
    id: 'build',
    number: 3,
    title: 'Write the code',
    hint: 'Syntax, a worked example and its output',
    start: 'pyspark-syntax',
  },
  {
    id: 'stick',
    number: 4,
    title: 'Make it stick',
    hint: 'Pitfalls, practice, a quiz and a recap',
    start: 'common-mistakes',
  },
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function write(file, contents) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, contents);
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function safeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function prefixFor(url) {
  const depth = path.posix.dirname(url).split('/').filter(Boolean).length;
  return depth ? '../'.repeat(depth) : '';
}

function lessonMinutes(lesson) {
  if (lesson.minutes) return Number(lesson.minutes);
  const words = lesson.body.split(/\s+/).length;
  return Math.max(5, Math.round(words / 180));
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function stageModules(stage, modules) {
  return stage.modules.map((id) => modules.find((module) => module.id === id)).filter(Boolean);
}

function stageLessons(stage, modules) {
  return stageModules(stage, modules).flatMap((module) => module.lessons);
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

// The Markdown renderer gives every custom block (output, quiz, exercise,
// diagram) an incrementing index and builds quiz ids as `<lesson key>-q<index>`.
// Extract quizzes with the same counter so review-hub answers and in-lesson
// answers share one id in localStorage.
const CUSTOM_BLOCKS = new Set(['output', 'quiz', 'exercise', 'diagram']);

function extractLessonQuizzes(lesson) {
  const quizzes = [];
  const lines = lesson.body.split('\n');
  let index = 0;
  let inFence = false;
  let lang = '';
  let buffer = [];
  for (const line of lines) {
    if (!inFence) {
      if (line.startsWith('```')) {
        inFence = true;
        lang = line.slice(3).trim().split(/\s+/)[0].toLowerCase();
        buffer = [];
      }
      continue;
    }
    if (line.trim() === '```') {
      inFence = false;
      if (!CUSTOM_BLOCKS.has(lang)) continue;
      if (lang === 'quiz') {
        let quiz = null;
        try {
          quiz = JSON.parse(buffer.join('\n'));
        } catch {
          quiz = null; // the renderer reports invalid JSON with a clearer error
        }
        if (quiz && quiz.question) {
          quizzes.push({
            id: `${lesson.key}-q${index}`,
            question: quiz.question,
            options: quiz.options || [],
            answer: Number(quiz.answer),
            explanation: quiz.explanation || '',
          });
        }
      }
      index += 1;
      continue;
    }
    buffer.push(line);
  }
  return quizzes;
}

function loadLessons() {
  return curriculum.map((module) => {
    const stage = stages.find((candidate) => candidate.modules.includes(module.id));
    const dir = path.join(CONTENT, 'lessons', module.slug);
    let files = [];
    if (fs.existsSync(dir)) {
      files = fs
        .readdirSync(dir)
        .filter((file) => file.endsWith('.md'))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    }
    const lessons = files.map((file, index) => {
      const raw = read(path.join(dir, file));
      let parsed;
      try {
        parsed = parseFrontmatter(raw);
      } catch (error) {
        throw new Error(`Invalid frontmatter in ${module.slug}/${file}: ${error.message}`);
      }
      const { data, body } = parsed;
      const slug = file.replace(/^\d+-/, '').replace(/\.md$/, '');
      return {
        ...data,
        slug,
        key: `${module.slug}/${slug}`,
        body,
        order: index + 1,
        url: `lessons/${module.slug}/${slug}.html`,
        moduleId: module.id,
        moduleSlug: module.slug,
        moduleTitle: module.title,
        stageId: stage?.id,
        stageSlug: stage?.slug,
        stageTitle: stage?.title,
        quizCount: (body.match(/^```quiz\b/gm) || []).length,
      };
    });
    return {
      ...module,
      stageId: stage?.id,
      stageSlug: stage?.slug,
      stageTitle: stage?.title,
      lessons,
    };
  });
}

function allLessons(modules) {
  return modules.flatMap((module) => module.lessons);
}

async function loadCookbook() {
  const dir = path.join(CONTENT, 'cookbook');
  const files = fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((file) => file.endsWith('.js')).sort()
    : [];
  const categories = [];
  for (const file of files) {
    // Dynamic import is fine: build.js is an ES module.
    const mod = await import(pathToFileURL(path.join(dir, file)).href);
    const category = mod.default;
    if (!category || !Array.isArray(category.examples)) {
      throw new Error(`Cookbook file ${file} must default-export { category, name, examples }`);
    }
    const examples = category.examples.map((example, index) => {
      const required = [
        'id',
        'title',
        'purpose',
        'difficulty',
        'imports',
        'code',
        'input',
        'output',
        'explanation',
        'useCase',
        'tip',
      ];
      for (const key of required) {
        if (!example[key]) {
          throw new Error(
            `Cookbook example ${index + 1} in ${file} is missing required field "${key}"`,
          );
        }
      }
      if (!['Beginner', 'Intermediate', 'Advanced', 'Interview'].includes(example.difficulty)) {
        throw new Error(`Cookbook example "${example.title}" has invalid difficulty`);
      }
      if (!/^[A-Za-z0-9_-]+$/.test(example.id)) {
        throw new Error(
          `Cookbook example "${example.title}" has invalid id "${example.id}" (use letters, digits, "-" or "_")`,
        );
      }
      return {
        ...example,
        category: category.category,
        categoryName: category.name,
        url: `cookbook.html#${example.id}`,
      };
    });
    categories.push({ category: category.category, name: category.name, examples });
  }
  const examples = categories.flatMap((category) => category.examples);
  const ids = new Set();
  for (const example of examples) {
    if (ids.has(example.id)) throw new Error(`Duplicate cookbook example id: ${example.id}`);
    ids.add(example.id);
  }
  return { categories, examples };
}

// ---------------------------------------------------------------------------
// Navigation (stage-grouped course tree)
// ---------------------------------------------------------------------------

function renderNav(modules, currentUrl, prefix, counts = {}) {
  const cookbookCount = counts.cookbookCount || 0;
  const quizCount = counts.quizCount || 0;
  const total = allLessons(modules).length;
  const currentModule = modules.find((module) =>
    currentUrl.startsWith(`lessons/${module.slug}/`),
  );
  const currentStage = stages.find((stage) => stage.modules.includes(currentModule?.id));

  const stageHtml = stages
    .map((stage) => {
      const mods = stageModules(stage, modules);
      const lessons = mods.flatMap((module) => module.lessons);
      const isCurrent = currentStage?.id === stage.id;
      const modulesHtml = mods
        .map((module) => {
          const isOpen = currentModule?.slug === module.slug;
          const lessonList = module.lessons
            .map(
              (lesson) =>
                `<li><a class="nav-lesson${lesson.url === currentUrl ? ' active' : ''}" href="${escapeHtml(prefix + lesson.url)}" data-lesson-link="${escapeHtml(lesson.key)}">` +
                `<span class="nav-check" aria-hidden="true"></span><span class="nav-lesson-title">${escapeHtml(lesson.title)}</span></a></li>`,
            )
            .join('');
          if (!module.lessons.length) {
            return (
              `<div class="nav-module nav-module-empty">` +
              `<span class="nav-module-num">${pad2(module.id)}</span>` +
              `<span class="nav-module-title">${escapeHtml(module.title)}</span>` +
              `<span class="nav-soon">Soon</span></div>`
            );
          }
          return (
            `<details class="nav-module"${isOpen ? ' open' : ''}>` +
            `<summary><span class="nav-module-num">${pad2(module.id)}</span>` +
            `<span class="nav-module-title">${escapeHtml(module.title)}</span>` +
            `<span class="nav-module-count">${module.lessons.length}</span>` +
            `<svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></summary>` +
            `<ul class="nav-lessons">${lessonList}</ul></details>`
          );
        })
        .join('');

      return [
        `<section class="nav-stage${isCurrent ? ' is-current' : ''}" data-nav-stage="${stage.id}">`,
        `<div class="nav-stage-head">`,
        `<a class="nav-stage-link" href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">`,
        `<span class="nav-stage-num">Stage ${stage.id}</span>`,
        `<span class="nav-stage-title">${escapeHtml(stage.title)}</span>`,
        `</a>`,
        `<span class="nav-stage-count" data-stage-count="${stage.id}">0/${lessons.length}</span>`,
        `</div>`,
        `<div class="nav-stage-bar" aria-hidden="true"><span data-stage-bar="${stage.id}"></span></div>`,
        `<div class="nav-stage-modules">${modulesHtml}</div>`,
        `</section>`,
      ].join('');
    })
    .join('');

  return [
    `<div class="nav-head"><span class="eyebrow">Your course</span><span class="nav-count"><span data-progress-done>0</span> / ${total}</span></div>`,
    `<div class="nav-progress" aria-hidden="true"><span data-nav-progress></span></div>`,
    `<nav class="course-tree" aria-label="Lessons">${stageHtml}</nav>`,
    `<div class="nav-extra">`,
    `<a href="${escapeHtml(prefix)}path.html"><span>Learning path</span><span class="nav-extra-meta">5 stages</span></a>`,
    `<a href="${escapeHtml(prefix)}review.html"><span>Practice &amp; review</span><span class="nav-extra-meta">${quizCount} questions</span></a>`,
    `<a href="${escapeHtml(prefix)}cookbook.html"><span>Cookbook</span><span class="nav-extra-meta">${cookbookCount} examples</span></a>`,
    `<a href="${escapeHtml(prefix)}cheat-sheet.html"><span>Cheat sheet</span><span class="nav-extra-meta">1 page</span></a>`,
    `<a href="${escapeHtml(prefix)}glossary.html"><span>Glossary</span><span class="nav-extra-meta">A–Z</span></a>`,
    `<a href="${escapeHtml(prefix)}bookmarks.html"><span>Bookmarks</span><span class="nav-extra-meta" data-bookmark-count>0</span></a>`,
    `</div>`,
    `<button class="nav-reset" type="button" data-reset-progress>Reset progress</button>`,
  ].join('');
}

// ---------------------------------------------------------------------------
// Lesson map (right rail) built from the four phases
// ---------------------------------------------------------------------------

function renderLessonMap(toc) {
  if (!toc.length) return '';
  const phaseByStart = new Map(LESSON_PHASES.map((phase) => [phase.start, phase]));
  const groups = [];
  let current = null;
  for (const heading of toc) {
    const phase = phaseByStart.get(heading.id);
    if (phase) {
      current = { phase, items: [] };
      groups.push(current);
      continue;
    }
    if (current) current.items.push(heading);
  }
  if (!groups.length) {
    return [
      `<div class="rail-block">`,
      `<p class="rail-title">On this page</p>`,
      `<nav class="toc" aria-label="Table of contents"><ul>`,
      ...toc.map(
        (heading) =>
          `<li class="toc-level-${heading.level}"><a href="#${heading.id}">${escapeHtml(heading.text)}</a></li>`,
      ),
      `</ul></nav></div>`,
    ].join('');
  }
  return [
    `<div class="rail-block">`,
    `<p class="rail-title">Lesson map</p>`,
    `<nav class="toc lesson-map" aria-label="Lesson steps">`,
    ...groups.map(({ phase, items }) =>
      [
        `<div class="map-group" data-map-phase="${phase.id}">`,
        `<a class="map-phase" href="#${phase.start}"><span class="map-phase-num" aria-hidden="true">${phase.number}</span><span>${escapeHtml(phase.title)}</span></a>`,
        items.length
          ? `<ul>${items
              .map(
                (heading) =>
                  `<li class="toc-level-${heading.level}"><a href="#${heading.id}">${escapeHtml(heading.text)}</a></li>`,
              )
              .join('')}</ul>`
          : '',
        `</div>`,
      ].join(''),
    ),
    `</nav></div>`,
  ].join('');
}

function renderProgressRail(lesson, prefix) {
  const stage = stages.find((candidate) => candidate.id === lesson.stageId);
  return [
    `<div class="rail-block progress-block">`,
    `<p class="rail-title">Your progress</p>`,
    `<div class="progress-ring" data-progress-ring style="--pct:0"><span data-progress-ring-label>0%</span></div>`,
    `<p class="progress-meta"><strong data-progress-done>0</strong> of <strong data-progress-total>0</strong> lessons complete</p>`,
    `<button class="btn btn-primary btn-block" type="button" data-mark-complete="${escapeHtml(lesson.key)}" data-label-done="Completed ✓" data-label-todo="Mark lesson complete">Mark lesson complete</button>`,
    `<button class="btn btn-ghost btn-block bookmark-btn" type="button" data-bookmark="${escapeHtml(lesson.key)}" aria-pressed="false">☆ Bookmark lesson</button>`,
    `</div>`,
    `<div class="rail-block meta-block">`,
    `<p class="rail-title">Lesson info</p>`,
    `<p class="meta-line"><span>Reading time</span><strong>${lessonMinutes(lesson)} min</strong></p>`,
    stage
      ? `<p class="meta-line"><span>Stage</span><strong><a href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">${stage.id} · ${escapeHtml(stage.title)}</a></strong></p>`
      : '',
    `<p class="meta-line"><span>Module</span><strong>${escapeHtml(lesson.moduleTitle)}</strong></p>`,
    `<p class="meta-line"><span>Level</span><strong>${escapeHtml(lesson.level || 'Core')}</strong></p>`,
    `</div>`,
    `<div class="rail-block rail-practice">`,
    `<p class="rail-title">Make it stick</p>`,
    `<p class="rail-note">Quizzing yourself beats rereading. Mix this lesson's ideas with others in a short, shuffled quiz.</p>`,
    `<a class="btn btn-ghost btn-block" href="${escapeHtml(prefix)}review.html${stage ? `?scope=${escapeHtml(stage.slug)}` : ''}">Quiz yourself →</a>`,
    `</div>`,
  ].join('');
}

function renderVideo(lesson, prefix) {
  if (!lesson.video) return '';
  const file = path.join(DIST, 'assets', 'videos', `${lesson.video}.mp4`);
  if (!fs.existsSync(file)) return '';
  const chapters = Array.isArray(lesson.chapters) ? lesson.chapters : [];
  // Captions are burned into every video; the WebVTT sidecar is the same
  // script as a real caption track for browsers, keyboard users and screen
  // readers (generated by scripts/sync_video_chapters.py).
  const vttFile = path.join(DIST, 'assets', 'videos', `${lesson.video}.vtt`);
  const track = fs.existsSync(vttFile)
    ? `<track kind="captions" src="${prefix}assets/videos/${escapeHtml(lesson.video)}.vtt" srclang="en" label="English captions">`
    : '';
  return [
    `<figure class="lesson-video" data-chapters="${escapeHtml(JSON.stringify(chapters))}">`,
    `<video controls preload="metadata" playsinline>`,
    `<source src="${prefix}assets/videos/${escapeHtml(lesson.video)}.mp4" type="video/mp4">`,
    track,
    `Your browser does not support embedded video.`,
    `</video>`,
    `<figcaption>${escapeHtml(lesson.videoCaption || 'Animated explainer')}</figcaption>`,
    `</figure>`,
  ].join('');
}

// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

function renderLayout({
  pageTitle,
  metaDescription,
  bodyClass,
  pageId,
  prefix,
  nav,
  content,
  rightRail = '',
  extraScripts = '',
}) {
  if (!ASSET_VERSION) {
    throw new Error('ASSET_VERSION is not set: compute it before rendering any page');
  }
  const tokens = {
    ASSET_VERSION: escapeHtml(ASSET_VERSION),
    PAGE_TITLE: escapeHtml(pageTitle),
    META_DESCRIPTION: escapeHtml(metaDescription || site.description),
    BODY_CLASS: escapeHtml(bodyClass),
    PAGE_ID: escapeHtml(pageId),
    PREFIX: escapeHtml(prefix),
    NAV: nav,
    CONTENT: content,
    RIGHT_RAIL: rightRail,
    EXTRA_SCRIPTS: extraScripts,
  };
  return read(path.join(SRC, 'layout.html')).replace(
    /\{\{([A-Z_]+)\}\}/g,
    (_, key) => tokens[key] ?? '',
  );
}

// Pair the "Commonly used code" block with its line-by-line explanation as a
// two-column grid (see .code-explain in site.css). Slices by heading position
// rather than matching tags, so nested markup such as the code figure is
// carried across verbatim. Lessons missing either heading are left unchanged.
function wrapCodeAndExplanation(body) {
  const codeStart = body.indexOf('<h2 id="commonly-used-code">');
  const explainStart =
    codeStart === -1 ? -1 : body.indexOf('<h2 id="line-by-line-explanation">', codeStart);
  if (codeStart === -1 || explainStart === -1) return body;

  const explainHeadingEnd = body.indexOf('</h2>', explainStart);
  if (explainHeadingEnd === -1) return body;

  const nextStart = body.indexOf('<h2 ', explainHeadingEnd);
  const rightEnd = nextStart === -1 ? body.length : nextStart;

  const left = body.slice(codeStart, explainStart);
  const rightHeading = body.slice(explainStart, explainHeadingEnd + '</h2>'.length);
  const rightContent = body.slice(explainHeadingEnd + '</h2>'.length, rightEnd);
  const wrapped =
    '<div class="code-explain">' +
    `<section class="code-explain-panel">${left}</section>` +
    `<section class="code-explain-panel">${rightHeading}<div class="code-explain-scroll">${rightContent}</div></section>` +
    '</div>';
  return body.slice(0, codeStart) + wrapped + body.slice(rightEnd);
}

// Insert the numbered phase banners before each phase's first `##` heading.
function injectLessonPhases(html) {
  let out = html;
  for (const phase of LESSON_PHASES) {
    const marker = `<h2 id="${phase.start}">`;
    const at = out.indexOf(marker);
    if (at === -1) continue;
    const banner = [
      `<div class="phase-banner" data-phase="${phase.id}">`,
      `<span class="phase-num" aria-hidden="true">${phase.number}</span>`,
      `<div class="phase-copy">`,
      `<span class="phase-step">Step ${phase.number} of ${LESSON_PHASES.length}</span>`,
      `<strong class="phase-title">${escapeHtml(phase.title)}</strong>`,
      `<span class="phase-hint">${escapeHtml(phase.hint)}</span>`,
      `</div></div>`,
    ].join('');
    out = out.slice(0, at) + banner + out.slice(at);
  }
  return out;
}

function renderTeachBack(lesson) {
  return [
    `<section class="teach-back" data-teach-back="${escapeHtml(lesson.key)}">`,
    `<div class="teach-back-head">`,
    `<span class="eyebrow">Teach it back</span>`,
    `<h2>Explain “${escapeHtml(lesson.title)}” in your own words</h2>`,
    `<p>Imagine a friend asks what it is and when to use it. Two or three sentences is enough — no looking back. Saved in this browser only.</p>`,
    `</div>`,
    `<textarea class="teach-input" data-teach-input rows="3" placeholder="It is … You use it when …" aria-label="Explain this lesson in your own words"></textarea>`,
    `<div class="teach-foot"><span class="teach-status" data-teach-status>Write your explanation without looking back.</span><button class="text-btn" type="button" data-teach-clear>Clear</button></div>`,
    `</section>`,
  ].join('');
}

function renderLesson(lesson, modules, nav, prefix, engine) {
  const toc = [];
  const body = injectLessonPhases(
    wrapCodeAndExplanation(
      engine.renderMarkdown(lesson.body, {
        toc,
        pageId: lesson.key,
      }),
    ),
  );
  const flat = allLessons(modules);
  const index = flat.findIndex((item) => item.url === lesson.url);
  const prev = flat[index - 1];
  const next = flat[index + 1];
  const stage = stages.find((candidate) => candidate.id === lesson.stageId);
  const moduleLessonCount = modules.find((module) => module.id === lesson.moduleId)?.lessons.length;

  const content = [
    `<article class="lesson" data-lesson>`,
    `<div class="reading-progress" aria-hidden="true"><span data-reading-progress></span></div>`,
    `<header class="lesson-header">`,
    `<p class="eyebrow lesson-eyebrow">`,
    stage
      ? `<a href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">Stage ${stage.id} · ${escapeHtml(stage.title)}</a><span class="eyebrow-sep" aria-hidden="true">/</span>`
      : '',
    `Module ${pad2(lesson.moduleId)} · ${escapeHtml(lesson.moduleTitle)}`,
    `</p>`,
    `<h1>${escapeHtml(lesson.title)}</h1>`,
    lesson.summary
      ? `<div class="lesson-keyidea"><span class="keyidea-label">The big idea</span><p>${escapeHtml(lesson.summary)}</p></div>`
      : '',
    `<div class="lesson-meta"><span>${lessonMinutes(lesson)} min</span><span>${escapeHtml(lesson.level || 'Core')}</span><span>Lesson ${lesson.order} of ${moduleLessonCount}</span></div>`,
    `</header>`,
    renderVideo(lesson, prefix),
    `<div class="lesson-body">${body}</div>`,
    `<footer class="lesson-footer">`,
    renderTeachBack(lesson),
    `<div class="complete-cta">`,
    `<div><p class="eyebrow">Finished this lesson?</p><p class="complete-title"><strong>${next ? 'Mark it complete and keep going.' : 'Mark it complete — you reached the end.'}</strong></p></div>`,
    `<button class="btn btn-primary" type="button" data-mark-complete="${escapeHtml(lesson.key)}"${next ? ` data-continue-href="${escapeHtml(prefix + next.url)}"` : ''} data-label-done="Completed ✓" data-label-todo="${next ? 'Mark complete & continue →' : 'Mark lesson complete'}">${next ? 'Mark complete & continue →' : 'Mark lesson complete'}</button>`,
    `</div>`,
    `<nav class="prev-next" aria-label="Lesson navigation">`,
    prev
      ? `<a class="prev" href="${escapeHtml(prefix + prev.url)}"><span>← Previous</span><strong>${escapeHtml(prev.title)}</strong></a>`
      : `<span></span>`,
    next
      ? `<a class="next" href="${escapeHtml(prefix + next.url)}"><span>Next →</span><strong>${escapeHtml(next.title)}</strong></a>`
      : `<span></span>`,
    `</nav></footer>`,
    `</article>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `${lesson.title} · ${site.title}`,
    metaDescription: lesson.summary || site.description,
    bodyClass: 'page-lesson with-rail',
    pageId: lesson.key,
    prefix,
    nav,
    content,
    rightRail: renderLessonMap(toc) + renderProgressRail(lesson, prefix),
  });
}

// ---------------------------------------------------------------------------
// Home, learning path and review pages
// ---------------------------------------------------------------------------

function renderStageStep(stage, modules, prefix, { headingLevel = 'h3' } = {}) {
  const mods = stageModules(stage, modules);
  const lessons = mods.flatMap((module) => module.lessons);
  const first = lessons[0];
  const heading = headingLevel;
  return [
    `<li class="stage-step" data-stage-card="${stage.id}">`,
    `<div class="stage-step-rail" aria-hidden="true"><span class="stage-step-dot">${stage.id}</span></div>`,
    `<article class="stage-card">`,
    `<div class="stage-card-top">`,
    `<span class="stage-card-label">Stage ${stage.id}${stage.label ? ` · ${escapeHtml(stage.label)}` : ''}</span>`,
    `<span class="stage-card-meta">${plural(mods.length, 'module')} · ${plural(lessons.length, 'lesson')}</span>`,
    `</div>`,
    `<${heading} class="stage-card-title"><a href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">${escapeHtml(stage.title)}</a></${heading}>`,
    `<p class="stage-card-desc">${escapeHtml(stage.description)}</p>`,
    `<ul class="stage-outcomes">${stage.outcomes.map((outcome) => `<li>${escapeHtml(outcome)}</li>`).join('')}</ul>`,
    `<div class="stage-card-foot">`,
    `<div class="stage-module-links">${mods
      .map(
        (module) =>
          `<a href="${escapeHtml(prefix + (module.lessons[0]?.url || '#'))}">${escapeHtml(module.title)}</a>`,
      )
      .join('')}</div>`,
    `<div class="stage-card-actions">`,
    first
      ? `<a class="text-link" href="${escapeHtml(prefix + first.url)}">Start${stage.id === 1 ? '' : ' stage'} →</a>`
      : '',
    `<a class="text-link text-link-muted" href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">See all ${lessons.length} lessons</a>`,
    `</div>`,
    `</div>`,
    `<div class="stage-bar" aria-hidden="true"><span data-stage-bar="${stage.id}"></span></div>`,
    `</article>`,
    `</li>`,
  ].join('');
}

function renderHome(modules, nav, prefix, stats) {
  const lessons = allLessons(modules);
  const totalLessons = lessons.length;
  const totalMinutes = lessons.reduce((sum, lesson) => sum + lessonMinutes(lesson), 0);
  const first = lessons[0];
  const reviewModule = modules.find((module) => module.id === 12);
  const projectsModule = modules.find((module) => module.id === 13);

  const content = [
    `<section class="hero">`,
    `<div class="hero-copy">`,
    `<p class="eyebrow">PySpark ${escapeHtml(site.version)} · free · no sign-up</p>`,
    `<h1>Learn PySpark, one <span class="hero-em">small step</span> at a time.</h1>`,
    `<p class="hero-lede">Plain-English lessons that explain the idea, show it running and check you got it. Go from your first DataFrame to production pipelines and interviews.</p>`,
    `<div class="hero-actions">`,
    `<a class="btn btn-primary btn-lg" href="${escapeHtml(prefix + (first?.url || '#'))}">Start Stage 1 <span aria-hidden="true">→</span></a>`,
    `<a class="btn btn-ghost btn-lg" href="${prefix}path.html">See the learning path</a>`,
    `</div>`,
    `<dl class="hero-stats">`,
    `<div><dt>Stages</dt><dd>5</dd></div>`,
    `<div><dt>Short lessons</dt><dd>${totalLessons}</dd></div>`,
    `<div><dt>Tested examples</dt><dd data-home-example-count>${stats.cookbookCount}</dd></div>`,
    `<div><dt>Animations</dt><dd>${stats.videoCount}</dd></div>`,
    `</dl>`,
    `</div>`,
    `<aside class="hero-card" aria-label="How every lesson works">`,
    `<p class="eyebrow">How every lesson works</p>`,
    `<ol class="loop-list">`,
    `<li><span class="loop-num" aria-hidden="true">1</span><div><strong>Understand</strong><span>One idea in plain words, with a real example.</span></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">2</span><div><strong>See it</strong><span>A diagram or short animation of the idea.</span></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">3</span><div><strong>Build it</strong><span>Copy-ready code, explained line by line.</span></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">4</span><div><strong>Make it stick</strong><span>A quick quiz, an exercise and a recap.</span></div></li>`,
    `</ol>`,
    `<p class="hero-card-note">Each lesson takes about ${Math.round(totalMinutes / totalLessons)} minutes — one idea at a time.</p>`,
    `</aside>`,
    `</section>`,
    `<section class="home-progress" data-home-progress hidden>`,
    `<div><p class="eyebrow">Continue where you left off</p><h2 data-continue-title>Pick up where you left off</h2></div>`,
    `<a class="btn btn-primary" data-continue-link href="#">Continue →</a>`,
    `</section>`,
    `<section class="home-section home-path">`,
    `<div class="section-head">`,
    `<div><p class="eyebrow">Your learning path</p><h2>Five stages, from zero to job ready</h2></div>`,
    `<a class="text-link" href="${prefix}path.html">Open the full course map →</a>`,
    `</div>`,
    `<ol class="stage-path">${stages.map((stage) => renderStageStep(stage, modules, prefix)).join('')}</ol>`,
    `</section>`,
    `<section class="home-section home-methods">`,
    `<div class="section-head">`,
    `<div><p class="eyebrow">Why it works</p><h2>Built on how people actually learn</h2></div>`,
    `<p>Evidence-based techniques, built into every page.</p>`,
    `</div>`,
    `<div class="method-grid">`,
    `<a class="method-card" href="${prefix}review.html">`,
    `<span class="method-tag">Retrieval practice</span>`,
    `<h3>Quiz yourself, don't reread</h3>`,
    `<p>A “check yourself” question in every lesson, plus a mixed review hub that brings back questions from every stage.</p>`,
    `<span class="text-link">Open Practice &amp; review →</span>`,
    `</a>`,
    `<a class="method-card" href="${prefix}cookbook.html">`,
    `<span class="method-tag">Concrete examples</span>`,
    `<h3>See it work on real data</h3>`,
    `<p>${stats.cookbookCount} complete, tested snippets — from cleaning one column to building a whole ETL pipeline.</p>`,
    `<span class="text-link">Browse the cookbook →</span>`,
    `</a>`,
    `<a class="method-card" href="${prefix}path.html">`,
    `<span class="method-tag">Dual coding</span>`,
    `<h3>Pictures, not walls of text</h3>`,
    `<p>${stats.videoCount} short animations and step-by-step diagrams sit right next to the idea they explain.</p>`,
    `<span class="text-link">See the stage map →</span>`,
    `</a>`,
    `<a class="method-card" href="${escapeHtml(prefix + (first?.url || '#'))}">`,
    `<span class="method-tag">Small steps</span>`,
    `<h3>One idea per lesson, clear next step</h3>`,
    `<p>Lessons take about ${Math.round(totalMinutes / totalLessons)} minutes. Your progress stays in your browser, so you can pick up where you left off.</p>`,
    `<span class="text-link">Start Stage 1 →</span>`,
    `</a>`,
    `</div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><p class="eyebrow">Reference &amp; practice</p><h2>When you need the answer fast</h2></div></div>`,
    `<div class="link-rows">`,
    `<a class="link-row" href="${prefix}review.html"><span><strong>Practice &amp; review</strong><span>${stats.quizCount} quiz questions, mixed and shuffled across the course.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cheat-sheet.html"><span><strong>Cheat sheet</strong><span>Every function and pattern on one page.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}glossary.html"><span><strong>Glossary</strong><span>Spark terms in plain English.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml((reviewModule?.lessons[0]?.url) || '#')}"><span><strong>Interview preparation</strong><span>Practice the questions that get asked, with model answers.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml((projectsModule?.lessons[0]?.url) || '#')}"><span><strong>Real-world projects</strong><span>${projectsModule ? projectsModule.lessons.length : 6} end-to-end projects to show an employer.</span></span><span>→</span></a>`,
    `</div>`,
    `</section>`,
  ].join('\n');

  return renderLayout({
    pageTitle: site.title,
    metaDescription: site.description,
    bodyClass: 'page-home',
    pageId: 'home',
    prefix,
    nav,
    content,
  });
}

function renderPathModule(module, prefix) {
  const first = module.lessons[0];
  return [
    `<article class="path-module">`,
    `<header class="path-module-head">`,
    `<span class="path-module-num">${pad2(module.id)}</span>`,
    `<div class="path-module-title">`,
    `<h4>${first ? `<a href="${escapeHtml(prefix + first.url)}">${escapeHtml(module.title)}</a>` : escapeHtml(module.title)}</h4>`,
    `<p>${escapeHtml(module.tagline || '')}</p>`,
    `</div>`,
    `<span class="path-module-count">${plural(module.lessons.length, 'lesson')}</span>`,
    `</header>`,
    `<ol class="path-lesson-list">${module.lessons
      .map(
        (lesson) =>
          `<li><a class="path-lesson" href="${escapeHtml(prefix + lesson.url)}" data-lesson-link="${escapeHtml(lesson.key)}"><span class="path-check" aria-hidden="true"></span><span>${escapeHtml(lesson.title)}</span></a></li>`,
      )
      .join('')}</ol>`,
    `</article>`,
  ].join('');
}

function renderPath(modules, nav, prefix, stats) {
  const lessons = allLessons(modules);
  const totalMinutes = lessons.reduce((sum, lesson) => sum + lessonMinutes(lesson), 0);

  const stagesHtml = stages
    .map((stage) => {
      const mods = stageModules(stage, modules);
      const stageLessons = mods.flatMap((module) => module.lessons);
      const first = stageLessons[0];
      return [
        `<li class="stage-step" id="${escapeHtml(stage.slug)}" data-stage-card="${stage.id}">`,
        `<div class="stage-step-rail" aria-hidden="true"><span class="stage-step-dot">${stage.id}</span></div>`,
        `<section class="stage-card path-stage">`,
        `<div class="stage-card-top">`,
        `<span class="stage-card-label">Stage ${stage.id}${stage.label ? ` · ${escapeHtml(stage.label)}` : ''}</span>`,
        `<span class="stage-card-meta"><span data-stage-progress-text="${stage.id}">0 of ${stageLessons.length} done</span> · ${plural(stageLessons.length, 'lesson')}</span>`,
        `</div>`,
        `<h2>${escapeHtml(stage.title)}</h2>`,
        `<p class="stage-card-desc">${escapeHtml(stage.description)}</p>`,
        `<div class="stage-bar" aria-hidden="true"><span data-stage-bar="${stage.id}"></span></div>`,
        `<div class="path-stage-columns">`,
        `<div class="path-outcomes">`,
        `<h3>By the end you can</h3>`,
        `<ul class="check-list">${stage.outcomes.map((outcome) => `<li>${escapeHtml(outcome)}</li>`).join('')}</ul>`,
        `<div class="path-stage-actions">`,
        first ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(prefix + first.url)}">Start stage ${stage.id} →</a>` : '',
        `<a class="btn btn-ghost btn-sm" href="${escapeHtml(prefix)}review.html?scope=${escapeHtml(stage.slug)}">Practise this stage</a>`,
        `</div>`,
        `</div>`,
        `<div class="path-modules">${mods.map((module) => renderPathModule(module, prefix)).join('')}</div>`,
        `</div>`,
        `</section>`,
        `</li>`,
      ].join('');
    })
    .join('');

  const content = [
    `<header class="page-header path-header">`,
    `<p class="eyebrow">Course map</p>`,
    `<h1>The learning path</h1>`,
    `<p class="page-lede">Five stages take you from zero to job ready. Follow them in order, or jump to the stage that matches what you already know. Every stage tells you what you will be able to do — and ends with a quiz you can practise.</p>`,
    `<dl class="path-summary">`,
    `<div><dt>Stages</dt><dd>5</dd></div>`,
    `<div><dt>Modules</dt><dd>${modules.length}</dd></div>`,
    `<div><dt>Lessons</dt><dd>${lessons.length}</dd></div>`,
    `<div><dt>Per lesson</dt><dd>≈ ${Math.round(totalMinutes / lessons.length)} min</dd></div>`,
    `</dl>`,
    `</header>`,
    `<ol class="stage-path stage-path-full">${stagesHtml}</ol>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `Learning path · ${site.title}`,
    metaDescription:
      'The five-stage PySpark learning path: foundations, how Spark works, everyday PySpark, real data at scale and job-ready projects.',
    bodyClass: 'page-path',
    pageId: 'path',
    prefix,
    nav,
    content,
  });
}

function renderReview(modules, nav, prefix, stats) {
  const stageOptions = stages
    .map(
      (stage) =>
        `<option value="${escapeHtml(stage.slug)}">Stage ${stage.id} · ${escapeHtml(stage.title)} (${stageLessons(stage, modules).reduce((n, lesson) => n + lesson.quizCount, 0)} questions)</option>`,
    )
    .join('');
  const moduleOptions = modules
    .map(
      (module) =>
        `<option value="module:${escapeHtml(module.slug)}">${pad2(module.id)} · ${escapeHtml(module.title)} (${module.lessons.reduce((n, lesson) => n + lesson.quizCount, 0)} questions)</option>`,
    )
    .join('');

  const stageCards = stages
    .map((stage) => {
      const mods = stageModules(stage, modules);
      const stageQuizCount = mods
        .flatMap((module) => module.lessons)
        .reduce((n, lesson) => n + lesson.quizCount, 0);
      return [
        `<article class="review-stage" data-stage-card="${stage.id}">`,
        `<div class="stage-card-top"><span class="stage-card-label">Stage ${stage.id}</span><span class="stage-card-meta">${plural(stageQuizCount, 'question')}</span></div>`,
        `<h3>${escapeHtml(stage.title)}</h3>`,
        `<p>${escapeHtml(stage.description)}</p>`,
        `<div class="stage-bar" aria-hidden="true"><span data-stage-bar="${stage.id}"></span></div>`,
        `<div class="review-stage-actions">`,
        `<button class="btn btn-ghost btn-sm" type="button" data-review-preset="${escapeHtml(stage.slug)}">Quiz me on this stage</button>`,
        `<a class="text-link text-link-muted" href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">Open stage →</a>`,
        `</div>`,
        `</article>`,
      ].join('');
    })
    .join('');

  const content = [
    `<header class="page-header review-header">`,
    `<p class="eyebrow">Practice &amp; review</p>`,
    `<h1>Quiz yourself. It's the fastest way to remember.</h1>`,
    `<p class="page-lede">Pulling an answer out of memory beats rereading it. Pick a scope, answer from memory, get instant feedback — then come back tomorrow and retry the questions you missed.</p>`,
    `</header>`,
    `<section class="review-app" data-review-app aria-label="Quiz runner">`,
    `<div class="review-launcher" data-review-launcher>`,
    `<div class="review-field">`,
    `<label for="review-scope">What do you want to practise?</label>`,
    `<select id="review-scope" data-review-scope>`,
    `<option value="all">Everything — mixed across all stages</option>`,
    `<optgroup label="Stage">${stageOptions}</optgroup>`,
    `<optgroup label="Module">${moduleOptions}</optgroup>`,
    `</select>`,
    `</div>`,
    `<fieldset class="review-count-field">`,
    `<legend>How many questions?</legend>`,
    `<label><input type="radio" name="review-count" value="5"> 5</label>`,
    `<label><input type="radio" name="review-count" value="10" checked> 10</label>`,
    `<label><input type="radio" name="review-count" value="20"> 20</label>`,
    `</fieldset>`,
    `<button class="btn btn-primary btn-lg" type="button" data-review-start>Start quiz <span aria-hidden="true">→</span></button>`,
    `<p class="review-launcher-note">${stats.quizCount} questions from every lesson. They are shuffled and mixed across lessons, so you practise choosing the right idea — not just remembering the order.</p>`,
    `</div>`,
    `<div class="review-runner" data-review-runner hidden>`,
    `<header class="review-runner-head">`,
    `<span class="eyebrow" data-review-progress-label>Question 1 of 10</span>`,
    `<div class="review-progress" aria-hidden="true"><span data-review-progress-bar></span></div>`,
    `<span class="review-score" data-review-score>0 correct</span>`,
    `</header>`,
    `<div class="review-card">`,
    `<p class="review-source" data-review-source></p>`,
    `<p class="review-question" data-review-question></p>`,
    `<div class="review-options" data-review-options role="group" aria-label="Answer choices"></div>`,
    `<div class="review-feedback" data-review-feedback hidden aria-live="polite"></div>`,
    `<div class="review-actions"><button class="btn btn-primary" type="button" data-review-next hidden>Next question →</button></div>`,
    `</div>`,
    `<button class="text-btn" type="button" data-review-quit>Quit quiz</button>`,
    `</div>`,
    `<div class="review-results" data-review-results hidden></div>`,
    `</section>`,
    `<section class="home-section" data-review-missed-section hidden>`,
    `<div class="section-head"><div><p class="eyebrow">Spaced review</p><h2>Review these next</h2></div><p>Questions you answered incorrectly last time.</p></div>`,
    `<div class="review-missed" data-review-missed></div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><p class="eyebrow">Short and focused</p><h2>Practise by stage</h2></div><p>One stage at a time.</p></div>`,
    `<div class="review-stage-grid">${stageCards}</div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><p class="eyebrow">Keep going</p><h2>More ways to practise</h2></div></div>`,
    `<div class="method-grid">`,
    `<a class="method-card" href="${prefix}cookbook.html"><span class="method-tag">${stats.cookbookCount} tested snippets</span><h3>PySpark Cookbook</h3><p>Copy-ready code for the things data engineers actually do, searchable by category and level.</p><span class="text-link">Open the cookbook →</span></a>`,
    `<a class="method-card" href="${prefix}${escapeHtml(modules.find((m) => m.id === 13)?.lessons[0]?.url || '#')}"><span class="method-tag">6 projects</span><h3>Real-world projects</h3><p>Build a CSV-to-Parquet ETL job, an SCD Type 2 pipeline and more, end to end.</p><span class="text-link">Start a project →</span></a>`,
    `<a class="method-card" href="${prefix}${escapeHtml(modules.find((m) => m.id === 12)?.lessons[0]?.url || '#')}"><span class="method-tag">9 lessons</span><h3>Interview preparation</h3><p>Python, SQL, PySpark coding, architecture and debugging questions with model answers.</p><span class="text-link">Practise interview questions →</span></a>`,
    `<a class="method-card" href="${prefix}cheat-sheet.html"><span class="method-tag">1 page</span><h3>Cheat sheet</h3><p>The functions and patterns you reach for most, all on one page.</p><span class="text-link">Open the cheat sheet →</span></a>`,
    `</div>`,
    `</section>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `Practice & review · ${site.title}`,
    metaDescription:
      'Quiz yourself on PySpark with 121 mixed, shuffled questions drawn from every lesson, with instant feedback and explanations.',
    bodyClass: 'page-review',
    pageId: 'review',
    prefix,
    nav,
    content,
  });
}

// ---------------------------------------------------------------------------
// Reference pages (unchanged content, new navigation)
// ---------------------------------------------------------------------------

function renderCookbook(cookbook, nav, prefix, engine) {
  const difficulties = ['Beginner', 'Intermediate', 'Advanced', 'Interview'];
  const categories = cookbook.categories
    .map(
      (category) =>
        `<button type="button" class="chip" data-category="${escapeHtml(category.category)}">${escapeHtml(category.category)} · ${escapeHtml(category.name)} <span>${category.examples.length}</span></button>`,
    )
    .join('');

  const cards = cookbook.examples
    .map((example) => {
      const searchable = [
        example.title,
        example.purpose,
        example.categoryName,
        example.code,
        example.explanation,
        example.useCase,
        example.difficulty,
      ]
        .join(' ')
        .toLowerCase();
      return [
        `<article class="cookbook-card" id="${escapeHtml(example.id)}" data-category="${escapeHtml(example.category)}" data-difficulty="${escapeHtml(example.difficulty)}" data-search="${escapeHtml(searchable)}">`,
        `<header class="cookbook-head">`,
        `<div class="tag-row"><span class="tag tag-cat">${escapeHtml(example.category)} · ${escapeHtml(example.categoryName)}</span><span class="tag tag-diff tag-${escapeHtml(example.difficulty.toLowerCase())}">${escapeHtml(example.difficulty)}</span></div>`,
        `<h2>${escapeHtml(example.title)}</h2>`,
        `<p class="cookbook-purpose">${escapeHtml(example.purpose)}</p>`,
        `</header>`,
        `<p class="imports-line"><span>Imports</span> <code>${escapeHtml(example.imports)}</code></p>`,
        engine.components.codeBlock({ lang: 'python', code: example.code }),
        `<div class="cookbook-notes">`,
        `<p><strong>How it works.</strong> ${escapeHtml(example.explanation)}</p>`,
        `<p><strong>Real-world use.</strong> ${escapeHtml(example.useCase)}</p>`,
        `<p><strong>Tip.</strong> ${escapeHtml(example.tip)}</p>`,
        `</div>`,
        `<div class="cookbook-io">`,
        `<details><summary>Sample input</summary><pre>${escapeHtml(example.input)}</pre></details>`,
        `<details><summary>Expected output</summary><pre>${escapeHtml(example.output)}</pre></details>`,
        `</div>`,
        `</article>`,
      ].join('');
    })
    .join('\n');

  const content = [
    `<header class="page-header cookbook-header">`,
    `<p class="eyebrow">Reference · ${cookbook.examples.length} examples</p>`,
    `<h1>PySpark Cookbook</h1>`,
    `<p class="page-lede">Short, complete, tested snippets for the things data engineers actually do. Every example assumes an active <code>SparkSession</code> named <code>spark</code>.</p>`,
    `</header>`,
    `<div class="cookbook-toolbar">`,
    `<div class="cookbook-toolbar-top">`,
    `<label class="cookbook-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="cookbook-search" type="search" aria-label="Search cookbook examples" placeholder="Search ${cookbook.examples.length} examples…" autocomplete="off"></label>`,
    `<button type="button" class="filter-toggle" data-filter-toggle aria-expanded="false" aria-controls="cookbook-filters">`,
    `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>`,
    `<span>Filters</span><span class="filter-active-count" data-filter-active-count hidden></span>`,
    `<svg class="filter-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`,
    `</button>`,
    `</div>`,
    `<div class="cookbook-filters" id="cookbook-filters" hidden>`,
    `<div class="filter-group" data-category-filters><button type="button" class="chip chip-active" data-category="all">All</button>${categories}</div>`,
    `<div class="filter-group" data-difficulty-filters><button type="button" class="chip chip-active" data-difficulty="all">Any level</button>${difficulties
      .map((difficulty) => `<button type="button" class="chip" data-difficulty="${difficulty}">${difficulty}</button>`)
      .join('')}</div>`,
    `</div>`,
    `<div class="cookbook-meta"><span data-cookbook-count>${cookbook.examples.length} examples</span><button type="button" class="text-btn" data-clear-filters>Clear filters</button></div>`,
    `</div>`,
    `<div class="cookbook-list" data-cookbook-list>${cards}</div>`,
    `<p class="empty-state" data-cookbook-empty hidden>No examples match those filters. Try a broader search.</p>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `PySpark Cookbook · ${site.title}`,
    metaDescription: 'A searchable PySpark cookbook with 150+ practical, tested code examples.',
    bodyClass: 'page-cookbook',
    pageId: 'cookbook',
    prefix,
    nav,
    content,
  });
}

function renderGlossary(terms, nav) {
  const content = [
    `<header class="page-header">`,
    `<p class="eyebrow">Reference</p>`,
    `<h1>Glossary</h1>`,
    `<p class="page-lede">Spark and data engineering terms, explained without the jargon.</p>`,
    `</header>`,
    `<label class="cookbook-search glossary-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="glossary-search" type="search" aria-label="Filter glossary terms" placeholder="Filter ${terms.length} terms…" autocomplete="off"></label>`,
    `<dl class="glossary-list" data-glossary-list>`,
    ...terms.map(
      (term) =>
        `<div class="glossary-entry" data-search="${escapeHtml(`${term.term} ${term.definition}`.toLowerCase())}"><dt id="${slugify(term.term)}">${escapeHtml(term.term)}</dt><dd>${escapeHtml(term.definition)}</dd></div>`,
    ),
    `</dl>`,
    `<p class="empty-state" data-glossary-empty hidden>No terms match that filter.</p>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `Glossary · ${site.title}`,
    metaDescription: 'A plain-English glossary of Apache Spark and data engineering terms.',
    bodyClass: 'page-glossary',
    pageId: 'glossary',
    prefix: '',
    nav,
    content,
  });
}

function renderBookmarks(nav) {
  const content = [
    `<header class="page-header">`,
    `<p class="eyebrow">Your learning</p>`,
    `<h1>Bookmarks</h1>`,
    `<p class="page-lede">Lessons you saved for later, stored in this browser.</p>`,
    `</header>`,
    `<div class="bookmarks-list" data-bookmarks-list></div>`,
    `<p class="empty-state" data-bookmarks-empty hidden>No bookmarks yet. Open a lesson and choose “Bookmark lesson”.</p>`,
  ].join('\n');
  return renderLayout({
    pageTitle: `Bookmarks · ${site.title}`,
    metaDescription: 'Your bookmarked PySpark lessons.',
    bodyClass: 'page-bookmarks',
    pageId: 'bookmarks',
    prefix: '',
    nav,
    content,
  });
}

function renderCheatSheet(nav, engine) {
  const file = path.join(CONTENT, 'pages', 'cheat-sheet.md');
  const raw = fs.existsSync(file) ? read(file) : '# Cheat sheet\n\nContent coming next.';
  const { data, body } = parseFrontmatter(raw);
  const toc = [];
  const html = engine.renderMarkdown(body, { toc, pageId: 'cheat-sheet' });
  const content = [
    `<header class="page-header">`,
    `<p class="eyebrow">Reference</p>`,
    `<h1>${escapeHtml(data.title || 'PySpark cheat sheet')}</h1>`,
    data.summary ? `<p class="page-lede">${escapeHtml(data.summary)}</p>` : '',
    `</header>`,
    `<div class="lesson-body cheatsheet-body">${html}</div>`,
  ].join('\n');
  return renderLayout({
    pageTitle: `${data.title || 'PySpark cheat sheet'} · ${site.title}`,
    metaDescription: data.summary || 'PySpark cheat sheet.',
    bodyClass: 'page-cheatsheet with-rail',
    pageId: 'cheat-sheet',
    prefix: '',
    nav,
    content,
    rightRail: renderToc(toc),
  });
}

function renderToc(toc) {
  if (!toc.length) return '';
  return [
    `<div class="rail-block">`,
    `<p class="rail-title">On this page</p>`,
    `<nav class="toc" aria-label="Table of contents"><ul>`,
    ...toc.map(
      (heading) =>
        `<li class="toc-level-${heading.level}"><a href="#${heading.id}">${escapeHtml(heading.text)}</a></li>`,
    ),
    `</ul></nav></div>`,
  ].join('');
}

function renderNotFound(nav, prefix) {
  const content = [
    `<header class="page-header">`,
    `<p class="eyebrow">404</p>`,
    `<h1>Page not found</h1>`,
    `<p class="page-lede">That page does not exist, or it may have moved.</p>`,
    `</header>`,
    `<div class="hero-actions">`,
    `<a class="btn btn-primary" href="${prefix}index.html">Go to home</a>`,
    `<a class="btn btn-ghost" href="${prefix}cookbook.html">Browse the cookbook</a>`,
    `<button class="btn btn-ghost" type="button" data-search-open>Search the course</button>`,
    `</div>`,
  ].join('\n');
  return renderLayout({
    pageTitle: `Page not found · ${site.title}`,
    metaDescription: 'That page does not exist, or it may have moved.',
    bodyClass: 'page-not-found',
    pageId: 'not-found',
    prefix,
    nav,
    content,
  });
}

function stripMarkdown(source) {
  return source
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`|~-]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSearchIndex(modules, cookbook, glossary) {
  const entries = [];
  for (const module of modules) {
    for (const lesson of module.lessons) {
      entries.push({
        kind: 'lesson',
        title: lesson.title,
        context: module.title,
        url: lesson.url,
        text: `${lesson.summary || ''} ${stripMarkdown(lesson.body).slice(0, 3500)}`,
      });
      const sections = lesson.body.split(/\n(?=##\s)/);
      for (const section of sections) {
        const heading = section.match(/^##\s+(.+)$/m)?.[1];
        if (!heading) continue;
        const text = stripMarkdown(section);
        if (text.length < 40) continue;
        entries.push({
          kind: 'lesson',
          title: heading,
          context: `${module.title} · ${lesson.title}`,
          url: `${lesson.url}#${slugify(heading)}`,
          text: text.slice(0, 1600),
        });
      }
    }
  }
  for (const example of cookbook.examples) {
    entries.push({
      kind: 'cookbook',
      title: example.title,
      context: `${example.category} · ${example.categoryName}`,
      url: example.url,
      text: [example.purpose, example.code, example.explanation, example.useCase]
        .join(' ')
        .slice(0, 2600),
    });
  }
  for (const term of glossary) {
    entries.push({
      kind: 'glossary',
      title: term.term,
      context: 'Glossary',
      url: `glossary.html#${slugify(term.term)}`,
      text: term.definition,
    });
  }
  return entries;
}

async function loadGlossary() {
  const file = path.join(CONTENT, 'glossary.js');
  if (!fs.existsSync(file)) return [];
  // The module is static; import() is used to keep the build async-safe.
  return import(pathToFileURL(file).href).then((mod) => mod.default || []);
}

function buildPracticeQuizzes(modules) {
  const quizzes = [];
  for (const module of modules) {
    for (const lesson of module.lessons) {
      for (const quiz of extractLessonQuizzes(lesson)) {
        quizzes.push({
          ...quiz,
          stageId: lesson.stageId,
          stageSlug: lesson.stageSlug,
          stageTitle: lesson.stageTitle,
          moduleId: lesson.moduleId,
          moduleSlug: module.slug,
          moduleTitle: module.title,
          lessonKey: lesson.key,
          lessonTitle: lesson.title,
          lessonUrl: lesson.url,
        });
      }
    }
  }
  return quizzes;
}

async function build() {
  const start = Date.now();
  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  const highlight = await createCodeHighlighter();
  const components = createComponents({ highlight });
  const engine = { components, renderMarkdown: createMarkdownRenderer({ components }) };

  // Copy static assets.
  ensureDir(path.join(DIST, 'assets'));
  fs.cpSync(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  // Bundle the client application (Bun resolves minisearch from node_modules).
  const bundle = await Bun.build({
    entrypoints: [path.join(SRC, 'client', 'app.js')],
    target: 'browser',
    minify: true,
  });
  if (!bundle.success) {
    for (const log of bundle.logs) console.error(log);
    throw new Error('Client bundle failed');
  }
  if (bundle.outputs.length !== 1) {
    throw new Error(`Client bundle produced ${bundle.outputs.length} outputs, expected exactly 1`);
  }
  const appJsText = await bundle.outputs[0].text();
  write(path.join(DIST, 'assets', 'js', 'app.js'), appJsText);

  // Copy rendered videos and their WebVTT caption sidecars when they exist.
  let videoCount = 0;
  const videoSrc = path.join(ROOT, 'videos', 'rendered');
  if (fs.existsSync(videoSrc)) {
    ensureDir(path.join(DIST, 'assets', 'videos'));
    for (const file of fs.readdirSync(videoSrc).filter((f) => /\.(mp4|vtt)$/.test(f))) {
      fs.copyFileSync(path.join(videoSrc, file), path.join(DIST, 'assets', 'videos', file));
      if (file.endsWith('.mp4')) videoCount += 1;
    }
  }

  const modules = loadLessons();
  const cookbook = await loadCookbook();
  const glossary = await loadGlossary();
  const lessons = allLessons(modules);

  if (!lessons.length) {
    console.warn('Warning: no lessons found yet under content/lessons/.');
  }

  const cookbookCount = cookbook.examples.length;
  const quizzes = buildPracticeQuizzes(modules);
  const quizCount = quizzes.length;
  const counts = { cookbookCount, quizCount };

  // Course data used by the client for navigation and progress.
  const courseData = {
    siteTitle: site.title,
    stages: stages.map((stage) => ({
      id: stage.id,
      slug: stage.slug,
      title: stage.title,
      moduleIds: stage.modules,
      lessonCount: stageLessons(stage, modules).length,
    })),
    modules: modules.map((module) => ({
      id: module.id,
      slug: module.slug,
      title: module.title,
      stageId: module.stageId,
      lessons: module.lessons.map((lesson) => ({
        slug: lesson.slug,
        key: lesson.key,
        title: lesson.title,
        url: lesson.url,
        moduleId: module.id,
        moduleTitle: module.title,
        moduleSlug: module.slug,
        stageId: lesson.stageId,
        stageSlug: lesson.stageSlug,
      })),
    })),
    totalLessons: lessons.length,
    cookbookExamples: cookbook.examples.length,
    glossaryTerms: glossary.length,
    quizQuestions: quizCount,
  };

  // Generate the client data files before rendering any page, so their exact
  // contents can be hashed into ASSET_VERSION and written verbatim below.
  const practiceDataJs = `window.PRACTICE = ${safeJson({ quizzes })};\n`;
  const courseDataJs = `window.COURSE = ${safeJson(courseData)};\n`;
  const searchIndexJs = `window.SEARCH_INDEX = ${safeJson(buildSearchIndex(modules, cookbook, glossary))};\n`;
  const versionHash = createHash('sha256');
  versionHash.update(read(path.join(SRC, 'assets', 'css', 'site.css')));
  versionHash.update(appJsText);
  versionHash.update(courseDataJs);
  versionHash.update(practiceDataJs);
  versionHash.update(searchIndexJs);
  ASSET_VERSION = versionHash.digest('hex').slice(0, 10);

  // Lesson pages.
  for (const module of modules) {
    for (const lesson of module.lessons) {
      const prefix = prefixFor(lesson.url);
      const nav = renderNav(modules, lesson.url, prefix, counts);
      write(path.join(DIST, lesson.url), renderLesson(lesson, modules, nav, prefix, engine));
    }
  }

  // Home, path, review, cookbook, glossary, cheat sheet and bookmarks.
  write(
    path.join(DIST, 'index.html'),
    renderHome(modules, renderNav(modules, '', '', counts), '', { cookbookCount, videoCount, quizCount }),
  );
  write(
    path.join(DIST, 'path.html'),
    renderPath(modules, renderNav(modules, 'path.html', '', counts), '', { cookbookCount, videoCount, quizCount }),
  );
  write(
    path.join(DIST, 'review.html'),
    renderReview(modules, renderNav(modules, 'review.html', '', counts), '', { cookbookCount, videoCount, quizCount }),
  );
  write(
    path.join(DIST, 'cookbook.html'),
    renderCookbook(cookbook, renderNav(modules, 'cookbook.html', '', counts), '', engine),
  );
  write(
    path.join(DIST, 'glossary.html'),
    renderGlossary(glossary, renderNav(modules, 'glossary.html', '', counts)),
  );
  write(
    path.join(DIST, 'bookmarks.html'),
    renderBookmarks(renderNav(modules, 'bookmarks.html', '', counts)),
  );
  write(
    path.join(DIST, 'cheat-sheet.html'),
    renderCheatSheet(renderNav(modules, 'cheat-sheet.html', '', counts), engine),
  );
  // GitHub Pages serves 404.html at the site root, so prefix = '' keeps
  // asset and navigation links relative to the root.
  write(path.join(DIST, '404.html'), renderNotFound(renderNav(modules, '', '', counts), ''));

  // Client data files (generated and hashed above; written verbatim).
  write(path.join(DIST, 'assets', 'js', 'course-data.js'), courseDataJs);
  write(path.join(DIST, 'assets', 'js', 'practice-data.js'), practiceDataJs);
  write(path.join(DIST, 'assets', 'js', 'search-index.js'), searchIndexJs);

  // GitHub Pages: skip Jekyll so all static assets serve verbatim.
  write(path.join(DIST, '.nojekyll'), '');

  // Data for the PySpark test harness.
  ensureDir(path.join(ROOT, 'tests', 'generated'));
  write(
    path.join(ROOT, 'tests', 'generated', 'cookbook.json'),
    JSON.stringify(
      cookbook.examples.map((example) => ({
        id: example.id,
        title: example.title,
        difficulty: example.difficulty,
        imports: example.imports,
        code: example.code,
        input: example.input,
        output: example.output,
      })),
      null,
      2,
    ),
  );

  const seconds = ((Date.now() - start) / 1000).toFixed(2);
  console.log(
    `Built ${lessons.length} lessons, ${cookbook.examples.length} cookbook examples, ${glossary.length} glossary terms, ${quizCount} quiz questions in ${seconds}s → dist/`,
  );
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
