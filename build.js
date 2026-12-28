// Static site generator for the PySpark learning platform.
// Run with: bun build.js
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { curriculum, stages, databricks, site } from './content/curriculum.js';
import { createMarkdownRenderer, escapeHtml, parseFrontmatter, renderInline, slugify } from './lib/markdown.js';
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
    hint: 'What it is and a real example',
    start: 'what-is-it',
  },
  {
    id: 'see',
    number: 2,
    title: 'See how it works',
    hint: 'How it works, with a diagram',
    start: 'how-it-works',
  },
  {
    id: 'build',
    number: 3,
    title: 'Write the code',
    hint: 'A worked example with line-by-line notes',
    start: 'code',
    altStarts: ['pyspark-syntax'], // lessons not yet moved to the short format
  },
  {
    id: 'stick',
    number: 4,
    title: 'Make it stick',
    hint: 'Mistakes, practice and a recap',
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

function extractLessonBlocks(lesson) {
  const quizzes = [];
  const exercises = [];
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
      if (lang === 'quiz' || lang === 'exercise') {
        let data = null;
        try {
          data = JSON.parse(buffer.join('\n'));
        } catch {
          data = null; // the renderer reports invalid JSON with a clearer error
        }
        if (data && lang === 'quiz' && data.question) {
          quizzes.push({
            id: `${lesson.key}-q${index}`,
            question: data.question,
            options: data.options || [],
            answer: Number(data.answer),
            explanation: data.explanation || '',
          });
        }
        if (data && lang === 'exercise' && data.solution) {
          exercises.push({
            id: `${lesson.key}-e${index}`,
            title: data.title || '',
            prompt: data.prompt || '',
            starter: data.starter || '',
            solution: data.solution,
            explanation: data.explanation || '',
            language: data.language || 'python',
          });
        }
      }
      index += 1;
      continue;
    }
    buffer.push(line);
  }
  return { quizzes, exercises };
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

function loadDatabricks() {
  return databricks.modules.map((entry) => {
    const file = path.join(CONTENT, 'databricks', entry.file);
    if (!fs.existsSync(file)) {
      throw new Error(`Missing Databricks guide file: content/databricks/${entry.file}`);
    }
    const raw = read(file);
    // The page header renders the module title; drop the markdown H1.
    const body = raw.replace(/^# .*\n+/, '');
    return { ...entry, body };
  });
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
  const exerciseCount = counts.exerciseCount || 0;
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
                `<li><a class="nav-lesson${lesson.url === currentUrl ? ' active' : ''}" href="${escapeHtml(prefix + lesson.url)}"${lesson.url === currentUrl ? ' aria-current="page"' : ''} data-lesson-link="${escapeHtml(lesson.key)}">` +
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

  const guideOpen = currentUrl === 'databricks.html' || currentUrl.startsWith('databricks/');
  const guideLinks = databricks.modules
    .map(
      (entry) =>
        `<li><a class="nav-guide-link${entry.url === currentUrl ? ' active' : ''}" href="${escapeHtml(prefix + entry.url)}"${entry.url === currentUrl ? ' aria-current="page"' : ''}><span class="nav-guide-num">${pad2(entry.id)}</span><span>${escapeHtml(entry.title)}</span></a></li>`,
    )
    .join('');
  const guideHtml = [
    `<details class="nav-guide"${guideOpen ? ' open' : ''}>`,
    `<summary><span>Databricks guide</span><span class="nav-extra-meta">100 Q&amp;A</span><svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></summary>`,
    `<ul class="nav-guide-list">${guideLinks}</ul>`,
    `</details>`,
  ].join('');

  return [
    `<div class="nav-head"><span class="eyebrow">Course</span><span class="nav-count"><span data-progress-done>0</span> / ${total}</span></div>`,
    `<div class="nav-progress" aria-hidden="true"><span data-nav-progress></span></div>`,
    `<nav class="course-tree" aria-label="Lessons">${stageHtml}</nav>`,
    guideHtml,
    `<div class="nav-extra">`,
    `<a href="${escapeHtml(prefix)}path.html"><span>Course map</span><span class="nav-extra-meta">5 stages</span></a>`,
    `<a href="${escapeHtml(prefix)}review.html"><span>Practice &amp; review</span><span class="nav-extra-meta">${quizCount} questions</span></a>`,
    `<a href="${escapeHtml(prefix)}exercises.html"><span>Exercises</span><span class="nav-extra-meta">${exerciseCount} tasks</span></a>`,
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
  const phaseByStart = new Map();
  for (const phase of LESSON_PHASES) {
    phaseByStart.set(phase.start, phase);
    for (const alt of phase.altStarts || []) phaseByStart.set(alt, phase);
  }
  const groups = [];
  let current = null;
  for (const heading of toc) {
    const phase = phaseByStart.get(heading.id);
    if (phase) {
      current = { phase, anchor: heading.id, items: [] };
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
    ...groups.map(({ phase, anchor, items }) =>
      [
        `<div class="map-group" data-map-phase="${phase.id}">`,
        `<a class="map-phase" href="#${anchor}"><span class="map-phase-num" aria-hidden="true">${phase.number}</span><span>${escapeHtml(phase.title)}</span></a>`,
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
    `<p class="rail-title">Practice</p>`,
    `<p class="rail-note">${stage ? `Questions from Stage ${stage.id}, shuffled.` : 'Questions from this lesson, shuffled.'}</p>`,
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

// Insert the numbered phase banners before each phase's first `##` heading.
// A lesson video (when present) goes at the end of the "See how it works"
// phase, right before the "Write the code" banner — the learner reads the
// idea first, then watches.
function injectLessonPhases(html, videoHtml = '') {
  let out = html;
  for (const phase of LESSON_PHASES) {
    const startId = [phase.start, ...(phase.altStarts || [])].find((id) => out.includes(`<h2 id="${id}">`));
    if (!startId) continue;
    const marker = `<h2 id="${startId}">`;
    const at = out.indexOf(marker);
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
  if (videoHtml) {
    const marker = '<div class="phase-banner" data-phase="build">';
    const at = out.indexOf(marker);
    out = at === -1 ? out + videoHtml : out.slice(0, at) + videoHtml + out.slice(at);
  }
  return out;
}

function renderLesson(lesson, modules, nav, prefix, engine) {
  const toc = [];
  const body = injectLessonPhases(
    engine.renderMarkdown(lesson.body, {
      toc,
      pageId: lesson.key,
    }),
    renderVideo(lesson, prefix),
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
      ? `<div class="lesson-keyidea"><span class="keyidea-label">Overview</span><p>${escapeHtml(lesson.summary)}</p></div>`
      : '',
    `<div class="lesson-meta"><span>${lessonMinutes(lesson)} min</span><span>${escapeHtml(lesson.level || 'Core')}</span><span>Lesson ${lesson.order} of ${moduleLessonCount}</span></div>`,
    `</header>`,
    `<div class="lesson-body">${body}</div>`,
    `<footer class="lesson-footer">`,
    `<div class="complete-cta">`,
    `<div><p class="eyebrow">Finished?</p><p class="complete-title"><strong>${next ? 'Next: ' + escapeHtml(next.title) : 'That is the last lesson.'}</strong></p></div>`,
    `<button class="btn btn-primary" type="button" data-mark-complete="${escapeHtml(lesson.key)}"${next ? ` data-continue-href="${escapeHtml(prefix + next.url)}"` : ''} data-label-done="Completed ✓" data-label-todo="${next ? 'Complete & continue →' : 'Complete lesson'}">${next ? 'Complete & continue →' : 'Complete lesson'}</button>`,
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
    `<span class="stage-card-label">Stage ${stage.id}</span>`,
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
    first ? `<a class="text-link" href="${escapeHtml(prefix + first.url)}">Start →</a>` : '',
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
  const first = lessons[0];
  const reviewModule = modules.find((module) => module.id === 12);
  const projectsModule = modules.find((module) => module.id === 13);

  const content = [
    `<section class="hero">`,
    `<div class="hero-copy">`,
    `<p class="eyebrow">PySpark ${escapeHtml(site.version)}</p>`,
    `<h1>Learn PySpark</h1>`,
    `<p class="hero-lede">Lessons, runnable examples and practice questions for PySpark 4.3.</p>`,
    `<div class="hero-actions">`,
    `<a class="btn btn-primary btn-lg" href="${escapeHtml(prefix + (first?.url || '#'))}">Start Stage 1 <span aria-hidden="true">→</span></a>`,
    `<a class="btn btn-ghost btn-lg" href="${prefix}path.html">Course map</a>`,
    `</div>`,
    `<dl class="hero-stats">`,
    `<div><dt>Stages</dt><dd>5</dd></div>`,
    `<div><dt>Lessons</dt><dd>${totalLessons}</dd></div>`,
    `<div><dt>Examples</dt><dd data-home-example-count>${stats.cookbookCount}</dd></div>`,
    `<div><dt>Videos</dt><dd>${stats.videoCount}</dd></div>`,
    `</dl>`,
    `</div>`,
    `<aside class="hero-card" aria-label="Lesson format">`,
    `<p class="eyebrow">Lesson format</p>`,
    `<ol class="loop-list">`,
    `<li><span class="loop-num" aria-hidden="true">1</span><div><strong>Understand</strong></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">2</span><div><strong>See it</strong></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">3</span><div><strong>Build it</strong></div></li>`,
    `<li><span class="loop-num" aria-hidden="true">4</span><div><strong>Check yourself</strong></div></li>`,
    `</ol>`,
    `</aside>`,
    `</section>`,
    `<section class="home-progress" data-home-progress hidden>`,
    `<div><p class="eyebrow">Continue where you left off</p><h2 data-continue-title>Pick up where you left off</h2></div>`,
    `<a class="btn btn-primary" data-continue-link href="#">Continue →</a>`,
    `</section>`,
    `<section class="home-section home-path">`,
    `<div class="section-head">`,
    `<div><h2>Stages</h2></div>`,
    `<a class="text-link" href="${prefix}path.html">Course map →</a>`,
    `</div>`,
    `<ol class="stage-path">${stages.map((stage) => renderStageStep(stage, modules, prefix)).join('')}</ol>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><p class="eyebrow">More</p><h2>Practice and reference</h2></div></div>`,
    `<div class="link-rows">`,
    `<a class="link-row" href="${prefix}review.html"><span><strong>Practice &amp; review</strong><span>${stats.quizCount} practice questions, shuffled.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}exercises.html"><span><strong>Coding exercises</strong><span>${stats.exerciseCount} short tasks with starter code and solutions.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}databricks.html"><span><strong>Databricks guide</strong><span>100 interview questions with answers.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cookbook.html"><span><strong>Cookbook</strong><span>${stats.cookbookCount} runnable examples.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cheat-sheet.html"><span><strong>Cheat sheet</strong><span>Common functions on one page.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}glossary.html"><span><strong>Glossary</strong><span>Spark terms defined.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml((reviewModule?.lessons[0]?.url) || '#')}"><span><strong>Interview questions</strong><span>9 lessons of practice questions.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml((projectsModule?.lessons[0]?.url) || '#')}"><span><strong>Projects</strong><span>${projectsModule ? projectsModule.lessons.length : 6} complete projects.</span></span><span>→</span></a>`,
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
        `<span class="stage-card-label">Stage ${stage.id}</span>`,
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
        first ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(prefix + first.url)}">Start Stage ${stage.id} →</a>` : '',
        `<a class="btn btn-ghost btn-sm" href="${escapeHtml(prefix)}review.html?scope=${escapeHtml(stage.slug)}">Quiz me</a>`,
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
    `<h1>Course map</h1>`,
    `<p class="page-lede">Five stages, 13 modules, 121 lessons. Start at Stage 1 or jump to a stage.</p>`,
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
    pageTitle: `Course map · ${site.title}`,
    metaDescription: 'Five stages, 13 modules and 121 lessons in the PySpark course.',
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
        `<article class="review-stage">`,
        `<div class="stage-card-top"><span class="stage-card-label">Stage ${stage.id}</span><span class="stage-card-meta">${plural(stageQuizCount, 'question')}</span></div>`,
        `<h3>${escapeHtml(stage.title)}</h3>`,
        `<p class="review-stage-progress"><span data-quiz-progress="${stage.id}">0 of ${stageQuizCount} correct</span></p>`,
        `<div class="review-progress review-stage-bar" aria-hidden="true"><span data-quiz-bar="${stage.id}"></span></div>`,
        `<div class="review-stage-actions">`,
        `<button class="btn btn-ghost btn-sm" type="button" data-review-preset="${escapeHtml(stage.slug)}">Quiz me</button>`,
        `<a class="text-link text-link-muted" href="${escapeHtml(prefix)}path.html#${escapeHtml(stage.slug)}">Open stage →</a>`,
        `</div>`,
        `</article>`,
      ].join('');
    })
    .join('');

  const content = [
    `<header class="page-header review-header">`,
    `<h1>Practice &amp; review</h1>`,
    `<p class="page-lede">${stats.quizCount} questions from the lessons, shuffled. Answer from memory, then read the explanation.</p>`,
    `</header>`,
    `<section class="review-stats" aria-label="Your practice progress">`,
    `<div class="review-stat"><span class="review-stat-value" data-review-stat="answered">0 / ${stats.quizCount}</span><span class="review-stat-label">questions answered</span></div>`,
    `<div class="review-stat"><span class="review-stat-value" data-review-stat="correct">0</span><span class="review-stat-label">correct</span></div>`,
    `<div class="review-stat"><span class="review-stat-value" data-review-stat="review">0</span><span class="review-stat-label">to review</span></div>`,
    `<div class="review-stat review-stat-bar"><div class="review-progress" aria-hidden="true"><span data-review-mastery-bar></span></div><span class="review-stat-label">coverage of all ${stats.quizCount} questions</span></div>`,
    `</section>`,
    `<section class="review-app" data-review-app aria-label="Quiz runner">`,
    `<div class="review-launcher" data-review-launcher>`,
    `<div class="review-field">`,
    `<label for="review-scope">What to practise</label>`,
    `<select id="review-scope" data-review-scope>`,
    `<option value="all">All stages — mixed</option>`,
    `<optgroup label="Stage">${stageOptions}</optgroup>`,
    `<optgroup label="Module">${moduleOptions}</optgroup>`,
    `</select>`,
    `</div>`,
    `<fieldset class="review-count-field">`,
    `<legend>Questions</legend>`,
    `<label><input type="radio" name="review-count" value="5"> 5</label>`,
    `<label><input type="radio" name="review-count" value="10" checked> 10</label>`,
    `<label><input type="radio" name="review-count" value="20"> 20</label>`,
    `</fieldset>`,
    `<button class="btn btn-primary btn-lg" type="button" data-review-start>Start quiz <span aria-hidden="true">→</span></button>`,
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
    `<div class="review-actions"><button class="btn btn-primary" type="button" data-review-next hidden>Next question →</button><span class="review-keys" aria-hidden="true">Keys: 1–4 or A–D to answer · Enter for next</span></div>`,
    `</div>`,
    `<button class="text-btn" type="button" data-review-quit>Quit quiz</button>`,
    `</div>`,
    `<div class="review-results" data-review-results hidden></div>`,
    `</section>`,
    `<section class="home-section" data-review-missed-section hidden>`,
    `<div class="section-head"><div><h2>Review these next</h2></div><p>Questions you missed.</p></div>`,
    `<div class="review-missed" data-review-missed></div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><h2>Practice by stage</h2></div></div>`,
    `<div class="review-stage-grid">${stageCards}</div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><div><h2>More practice</h2></div></div>`,
    `<div class="link-rows">`,
    `<a class="link-row" href="${prefix}exercises.html"><span><strong>Coding exercises</strong><span>${stats.exerciseCount} short tasks with starter code and solutions.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cookbook.html"><span><strong>Cookbook</strong><span>${stats.cookbookCount} runnable examples.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml(modules.find((m) => m.id === 13)?.lessons[0]?.url || '#')}"><span><strong>Projects</strong><span>6 complete projects.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}${escapeHtml(modules.find((m) => m.id === 12)?.lessons[0]?.url || '#')}"><span><strong>Interview questions</strong><span>9 lessons.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cheat-sheet.html"><span><strong>Cheat sheet</strong><span>One page.</span></span><span>→</span></a>`,
    `</div>`,
    `</section>`,
  ].join('\n');

  return renderLayout({
    pageTitle: `Practice & review · ${site.title}`,
    metaDescription: '121 PySpark questions, shuffled, with instant feedback and explanations.',
    bodyClass: 'page-review',
    pageId: 'review',
    prefix,
    nav,
    content,
  });
}

function renderExercises(modules, exercises, nav, prefix, engine) {
  const chips = [
    `<button type="button" class="chip chip-active" data-ex-filter="all" aria-pressed="true">All <span>${exercises.length}</span></button>`,
    ...stages.map((stage) => {
      const count = exercises.filter((item) => item.stageId === stage.id).length;
      return `<button type="button" class="chip" data-ex-filter="${stage.id}" aria-pressed="false">Stage ${stage.id} · ${escapeHtml(stage.title)} <span>${count}</span></button>`;
    }),
  ].join('');

  const sections = stages
    .map((stage) => {
      const items = exercises.filter((item) => item.stageId === stage.id);
      if (!items.length) return '';
      const cards = items
        .map((item, index) =>
          [
            `<article class="ex-card" id="${escapeHtml(item.id.replace(/[^a-zA-Z0-9]+/g, '-'))}">`,
            `<header class="ex-head">`,
            `<span class="ex-num">${pad2(index + 1)}</span>`,
            `<div class="ex-titles">`,
            `<h3>${renderInline(item.title)}</h3>`,
            `<p class="ex-source"><a href="${escapeHtml(prefix + item.lessonUrl)}">${escapeHtml(item.lessonTitle)}</a><span class="eyebrow-sep" aria-hidden="true">/</span>Module ${pad2(item.moduleId)} · ${escapeHtml(item.moduleTitle)}</p>`,
            `</div>`,
            `</header>`,
            `<p class="ex-prompt">${renderInline(item.prompt)}</p>`,
            `<span class="ex-label">Starter</span>`,
            engine.components.codeBlock({ lang: item.language, code: item.starter, label: 'Starter code' }),
            item.solution
              ? [
                  `<details class="ex-solution">`,
                  `<summary>Show solution</summary>`,
                  engine.components.codeBlock({ lang: item.language, code: item.solution, label: 'Solution' }),
                  item.explanation ? `<p class="ex-note">${renderInline(item.explanation)}</p>` : '',
                  `</details>`,
                ].join('')
              : '',
            `</article>`,
          ].join(''),
        )
        .join('\n');
      return [
        `<section class="ex-stage" data-ex-stage="${stage.id}" aria-labelledby="ex-stage-${stage.id}">`,
        `<div class="section-head"><div><h2 id="ex-stage-${stage.id}">Stage ${stage.id} · ${escapeHtml(stage.title)}</h2></div><span class="stage-card-meta">${plural(items.length, 'exercise')}</span></div>`,
        `<div class="ex-list">${cards}</div>`,
        `</section>`,
      ].join('\n');
    })
    .join('\n');

  const content = [
    `<header class="page-header ex-header">`,
    `<p class="eyebrow">Practice</p>`,
    `<h1>Coding exercises</h1>`,
    `<p class="page-lede">${exercises.length} short tasks from the lessons. Write your attempt, then open the solution.</p>`,
    `<div class="hero-actions"><a class="btn btn-ghost" href="${prefix}review.html">Quiz yourself →</a></div>`,
    `</header>`,
    `<div class="ex-filters filter-group" data-ex-filters role="group" aria-label="Filter exercises by stage">${chips}</div>`,
    `${sections}`,
  ].join('\n');

  return renderLayout({
    pageTitle: `Coding exercises · ${site.title}`,
    metaDescription:
      '121 short PySpark coding exercises with starter code, solutions and explanations, grouped by stage.',
    bodyClass: 'page-exercises',
    pageId: 'exercises',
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

function renderDatabricksIndex(nav, prefix) {
  const rows = databricks.modules
    .map((entry) =>
      [
        `<a class="link-row db-row" href="${escapeHtml(prefix + entry.url)}">`,
        `<span class="db-row-main"><span class="db-row-num">${pad2(entry.id)}</span>`,
        `<span class="db-row-text"><strong>${escapeHtml(entry.title)}</strong><span>${escapeHtml(entry.summary)}</span></span></span>`,
        `<span class="db-row-meta">${escapeHtml(entry.meta)} →</span>`,
        `</a>`,
      ].join(''),
    )
    .join('\n');
  const first = databricks.modules[0];
  const cards = databricks.modules[databricks.modules.length - 1];
  const content = [
    `<header class="page-header">`,
    `<p class="eyebrow">Interview guide</p>`,
    `<h1>Databricks interview guide</h1>`,
    `<p class="page-lede">100 questions from the Databricks Data Engineer interview deck, answered in 10 modules, plus flashcards.</p>`,
    `<div class="hero-actions">`,
    `<a class="btn btn-primary" href="${escapeHtml(prefix + first.url)}">Start Module 1 <span aria-hidden="true">→</span></a>`,
    `<a class="btn btn-ghost" href="${escapeHtml(prefix + cards.url)}">Flashcards</a>`,
    `</div>`,
    `</header>`,
    `<div class="link-rows db-list">${rows}</div>`,
    `<p class="db-source">${escapeHtml(databricks.source)}</p>`,
  ].join('\n');
  return renderLayout({
    pageTitle: `Databricks interview guide · ${site.title}`,
    metaDescription:
      'Databricks interview questions with answers: 100 questions in 10 modules, with a coding round, scenarios and flashcards.',
    bodyClass: 'page-databricks',
    pageId: 'databricks',
    prefix,
    nav,
    content,
  });
}

function renderDatabricksModule(entry, entries, nav, prefix, engine) {
  const toc = [];
  const html = engine.renderMarkdown(entry.body, { toc, pageId: `databricks-${entry.slug}` });
  const index = entries.findIndex((item) => item.slug === entry.slug);
  const prev = entries[index - 1];
  const next = entries[index + 1];
  const content = [
    `<article class="lesson db-lesson">`,
    `<header class="lesson-header">`,
    `<p class="eyebrow lesson-eyebrow"><a href="${escapeHtml(prefix)}databricks.html">Databricks guide</a><span class="eyebrow-sep" aria-hidden="true">/</span>${escapeHtml(entry.meta)}</p>`,
    `<h1>${escapeHtml(entry.title)}</h1>`,
    `<p class="lesson-summary">${escapeHtml(entry.summary)}</p>`,
    `<div class="lesson-meta"><span>${entry.id} of ${entries.length}</span><span>${escapeHtml(entry.meta)}</span></div>`,
    `</header>`,
    `<div class="lesson-body">${html}</div>`,
    `<footer class="lesson-footer">`,
    `<nav class="prev-next" aria-label="Guide navigation">`,
    prev
      ? `<a class="prev" href="${escapeHtml(prefix + prev.url)}"><span>← Previous</span><strong>${escapeHtml(prev.title)}</strong></a>`
      : `<span></span>`,
    next
      ? `<a class="next" href="${escapeHtml(prefix + next.url)}"><span>Next →</span><strong>${escapeHtml(next.title)}</strong></a>`
      : `<span></span>`,
    `</nav>`,
    `</footer>`,
    `</article>`,
  ].join('\n');
  return renderLayout({
    pageTitle: `${entry.title} · Databricks guide · ${site.title}`,
    metaDescription: entry.summary,
    bodyClass: 'page-lesson page-databricks with-rail',
    pageId: `databricks-${entry.slug}`,
    prefix,
    nav,
    content,
    rightRail: renderToc(toc),
  });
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

function buildSearchIndex(modules, cookbook, glossary, dbEntries = []) {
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
  entries.push({
    kind: 'databricks',
    title: 'Databricks interview guide',
    context: 'Interview guide',
    url: 'databricks.html',
    text: 'Databricks interview guide. 100 questions from the Databricks Data Engineer interview deck, answered in 10 modules: lakehouse, Spark execution, joins, Delta Lake, medallion, streaming, Lakeflow, Unity Catalog, coding round, scenarios and flashcards.',
  });
  for (const entry of dbEntries) {
    entries.push({
      kind: 'databricks',
      title: entry.title,
      context: `Databricks guide · ${entry.meta}`,
      url: entry.url,
      text: stripMarkdown(entry.body).slice(0, 5000),
    });
  }
  entries.push({
    kind: 'page',
    title: 'Coding exercises',
    context: 'Practice',
    url: 'exercises.html',
    text: 'Coding exercises: 121 short PySpark tasks with starter code, solutions and explanations, grouped by stage.',
  });
  entries.push({
    kind: 'page',
    title: 'Course map',
    context: 'Course',
    url: 'path.html',
    text: 'Course map. Five stages, 13 modules, 121 lessons: Foundations, How Spark works, Everyday PySpark, Real data at scale, Job ready. What each stage covers and what you can do at the end.',
  });
  entries.push({
    kind: 'page',
    title: 'Practice & review',
    context: 'Practice',
    url: 'review.html',
    text: 'Practice and review. Quiz yourself with shuffled questions from all 121 lessons. Choose a stage or module, answer from memory, read the explanation, retry missed questions.',
  });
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

function buildPracticeData(modules) {
  const quizzes = [];
  const exercises = [];
  for (const module of modules) {
    for (const lesson of module.lessons) {
      const context = {
        stageId: lesson.stageId,
        stageSlug: lesson.stageSlug,
        stageTitle: lesson.stageTitle,
        moduleId: lesson.moduleId,
        moduleSlug: module.slug,
        moduleTitle: module.title,
        lessonKey: lesson.key,
        lessonTitle: lesson.title,
        lessonUrl: lesson.url,
      };
      const blocks = extractLessonBlocks(lesson);
      for (const quiz of blocks.quizzes) quizzes.push({ ...quiz, ...context });
      for (const exercise of blocks.exercises) exercises.push({ ...exercise, ...context });
    }
  }
  return { quizzes, exercises };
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
  const dbEntries = loadDatabricks();
  const cookbook = await loadCookbook();
  const glossary = await loadGlossary();
  const lessons = allLessons(modules);

  if (!lessons.length) {
    console.warn('Warning: no lessons found yet under content/lessons/.');
  }

  const cookbookCount = cookbook.examples.length;
  const { quizzes, exercises } = buildPracticeData(modules);
  const quizCount = quizzes.length;
  const exerciseCount = exercises.length;
  const counts = { cookbookCount, quizCount, exerciseCount };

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
    exerciseTasks: exerciseCount,
  };

  // Generate the client data files before rendering any page, so their exact
  // contents can be hashed into ASSET_VERSION and written verbatim below.
  const practiceDataJs = `window.PRACTICE = ${safeJson({ quizzes, exercises })};\n`;
  const courseDataJs = `window.COURSE = ${safeJson(courseData)};\n`;
  const searchIndexJs = `window.SEARCH_INDEX = ${safeJson(buildSearchIndex(modules, cookbook, glossary, dbEntries))};\n`;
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
    renderHome(modules, renderNav(modules, '', '', counts), '', { cookbookCount, videoCount, quizCount, exerciseCount }),
  );
  write(
    path.join(DIST, 'path.html'),
    renderPath(modules, renderNav(modules, 'path.html', '', counts), '', { cookbookCount, videoCount, quizCount }),
  );
  write(
    path.join(DIST, 'review.html'),
    renderReview(modules, renderNav(modules, 'review.html', '', counts), '', { cookbookCount, videoCount, quizCount, exerciseCount }),
  );
  write(
    path.join(DIST, 'exercises.html'),
    renderExercises(modules, exercises, renderNav(modules, 'exercises.html', '', counts), '', engine),
  );
  // Databricks interview guide: overview and module pages.
  write(
    path.join(DIST, 'databricks.html'),
    renderDatabricksIndex(renderNav(modules, 'databricks.html', '', counts), ''),
  );
  for (const entry of dbEntries) {
    const prefix = prefixFor(entry.url);
    write(
      path.join(DIST, entry.url),
      renderDatabricksModule(entry, dbEntries, renderNav(modules, entry.url, prefix, counts), prefix, engine),
    );
  }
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
    `Built ${lessons.length} lessons, ${cookbook.examples.length} cookbook examples, ${glossary.length} glossary terms, ${quizCount} quiz questions, ${exerciseCount} coding exercises in ${seconds}s → dist/`,
  );
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
