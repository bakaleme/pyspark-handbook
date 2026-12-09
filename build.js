// Static site generator for the PySpark learning platform.
// Run with: bun build.js
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { curriculum, site } from './content/curriculum.js';
import { createMarkdownRenderer, escapeHtml, parseFrontmatter, slugify } from './lib/markdown.js';
import { createComponents } from './lib/components.js';
import { createCodeHighlighter } from './lib/highlight.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// First 10 hex chars of sha256(css + app.js + course-data.js + search-index.js).
// Set in build() before any page renders; renderLayout refuses to render
// without it so pages never ship with an unversioned (?v=) asset URL.
let ASSET_VERSION = '';
const SRC = path.join(ROOT, 'src');
const CONTENT = path.join(ROOT, 'content');
const DIST = path.join(ROOT, 'dist');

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

function loadLessons() {
  return curriculum.map((module) => {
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
      };
    });
    return { ...module, lessons };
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

function renderNav(modules, currentUrl, prefix, cookbookCount = 0) {
  const total = allLessons(modules).length;
  const currentModule = modules.find((module) =>
    currentUrl.startsWith(`lessons/${module.slug}/`),
  );
  const modulesHtml = modules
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
          `<span class="nav-module-num">${String(module.id).padStart(2, '0')}</span>` +
          `<span class="nav-module-title">${escapeHtml(module.title)}</span>` +
          `<span class="nav-soon">Soon</span></div>`
        );
      }
      return (
        `<details class="nav-module"${isOpen ? ' open' : ''}>` +
        `<summary><span class="nav-module-num">${String(module.id).padStart(2, '0')}</span>` +
        `<span class="nav-module-title">${escapeHtml(module.title)}</span>` +
        `<svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></summary>` +
        `<ul class="nav-lessons">${lessonList}</ul></details>`
      );
    })
    .join('');

  return [
    `<div class="nav-head"><span class="eyebrow">Course</span><span class="nav-count">${total} lessons</span></div>`,
    `<nav class="course-tree" aria-label="Lessons">${modulesHtml}</nav>`,
    `<div class="nav-extra">`,
    `<a href="${prefix}cookbook.html"><span>Cookbook</span><span class="nav-extra-meta">${cookbookCount} examples</span></a>`,
    `<a href="${prefix}cheat-sheet.html"><span>Cheat sheet</span><span class="nav-extra-meta">1 page</span></a>`,
    `<a href="${prefix}glossary.html"><span>Glossary</span><span class="nav-extra-meta">A–Z</span></a>`,
    `<a href="${prefix}bookmarks.html"><span>Bookmarks</span><span class="nav-extra-meta" data-bookmark-count>0</span></a>`,
    `</div>`,
    `<button class="nav-reset" type="button" data-reset-progress>Reset progress</button>`,
  ].join('');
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

function renderProgressRail(lesson) {
  return [
    `<div class="rail-block progress-block">`,
    `<p class="rail-title">Course progress</p>`,
    `<div class="progress-ring" data-progress-ring style="--pct:0"><span data-progress-ring-label>0%</span></div>`,
    `<p class="progress-meta"><strong data-progress-done>0</strong> of <strong data-progress-total>0</strong> lessons complete</p>`,
    `<button class="btn btn-primary btn-block" type="button" data-mark-complete="${escapeHtml(lesson.key)}" data-label-done="Completed ✓" data-label-todo="Mark lesson complete">Mark lesson complete</button>`,
    `<button class="btn btn-ghost btn-block bookmark-btn" type="button" data-bookmark="${escapeHtml(lesson.key)}" aria-pressed="false">☆ Bookmark lesson</button>`,
    `</div>`,
    `<div class="rail-block meta-block">`,
    `<p class="rail-title">Lesson info</p>`,
    `<p class="meta-line"><span>Reading time</span><strong>${lessonMinutes(lesson)} min</strong></p>`,
    `<p class="meta-line"><span>Module</span><strong>${escapeHtml(lesson.moduleTitle)}</strong></p>`,
    `<p class="meta-line"><span>Level</span><strong>${escapeHtml(lesson.level || 'Core')}</strong></p>`,
    `</div>`,
  ].join('');
}

function renderVideo(lesson, prefix) {
  if (!lesson.video) return '';
  const file = path.join(DIST, 'assets', 'videos', `${lesson.video}.mp4`);
  if (!fs.existsSync(file)) return '';
  const chapters = Array.isArray(lesson.chapters) ? lesson.chapters : [];
  return [
    `<figure class="lesson-video" data-chapters="${escapeHtml(JSON.stringify(chapters))}">`,
    `<video controls preload="metadata" playsinline>`,
    `<source src="${prefix}assets/videos/${escapeHtml(lesson.video)}.mp4" type="video/mp4">`,
    `Your browser does not support embedded video.`,
    `</video>`,
    `<figcaption>${escapeHtml(lesson.videoCaption || 'Animated explainer')}</figcaption>`,
    `</figure>`,
  ].join('');
}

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

function renderLesson(lesson, modules, nav, prefix, engine) {
  const toc = [];
  const body = wrapCodeAndExplanation(
    engine.renderMarkdown(lesson.body, {
      toc,
      pageId: lesson.key,
    }),
  );
  const flat = allLessons(modules);
  const index = flat.findIndex((item) => item.url === lesson.url);
  const prev = flat[index - 1];
  const next = flat[index + 1];

  const content = [
    `<article class="lesson">`,
    `<header class="lesson-header">`,
    `<p class="eyebrow">Module ${String(lesson.moduleId).padStart(2, '0')} · ${escapeHtml(lesson.moduleTitle)}</p>`,
    `<h1>${escapeHtml(lesson.title)}</h1>`,
    lesson.summary ? `<p class="lesson-summary">${escapeHtml(lesson.summary)}</p>` : '',
    `<div class="lesson-meta"><span>${lessonMinutes(lesson)} min read</span><span>Lesson ${lesson.order}</span><span>${escapeHtml(lesson.level || 'Core')}</span></div>`,
    `</header>`,
    renderVideo(lesson, prefix),
    `<div class="lesson-body">${body}</div>`,
    `<footer class="lesson-footer">`,
    `<div class="complete-cta">`,
    `<p><strong>Finished this lesson?</strong><br>Mark it complete to track your progress.</p>`,
    `<button class="btn btn-primary" type="button" data-mark-complete="${escapeHtml(lesson.key)}" data-label-done="Completed ✓" data-label-todo="Mark lesson complete">Mark lesson complete</button>`,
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
    rightRail: renderToc(toc) + renderProgressRail(lesson),
  });
}

function renderModuleCard(module, prefix) {
  const first = module.lessons[0];
  const count = module.lessons.length;
  return [
    `<a class="module-row${first ? '' : ' module-row-empty'}" ${first ? `href="${escapeHtml(prefix + first.url)}"` : 'aria-disabled="true"'} data-module-card="${escapeHtml(module.slug)}">`,
    `<span class="module-num">${String(module.id).padStart(2, '0')}</span>`,
    `<span class="module-info"><strong>${escapeHtml(module.title)}</strong><span>${escapeHtml(module.tagline)}</span></span>`,
    `<span class="module-count">${count ? `${count} lessons` : 'Soon'}</span>`,
    `<span class="module-arrow" aria-hidden="true">→</span>`,
    `</a>`,
  ].join('');
}

function renderHome(modules, nav, prefix, cookbookCount = 0, videoCount = 0) {
  const totalLessons = allLessons(modules).length;
  const content = [
    `<section class="hero">`,
    `<p class="eyebrow">PySpark ${escapeHtml(site.version)} · from zero to job ready</p>`,
    `<h1>Learn PySpark by building things that actually run.</h1>`,
    `<p class="hero-lede">${escapeHtml(site.description)}</p>`,
    `<div class="hero-actions">`,
    `<a class="btn btn-primary" href="${escapeHtml(prefix + (modules[0]?.lessons[0]?.url || '#'))}">Start with lesson 1</a>`,
    `<a class="btn btn-ghost" href="${prefix}cookbook.html">Browse the cookbook</a>`,
    `</div>`,
    `<dl class="hero-stats">`,
    `<div><dt>Modules</dt><dd>13</dd></div>`,
    `<div><dt>Lessons</dt><dd>${totalLessons}</dd></div>`,
    `<div><dt>Cookbook examples</dt><dd data-home-example-count>${cookbookCount}</dd></div>`,
    `<div><dt>Animated videos</dt><dd>${videoCount}</dd></div>`,
    `<div><dt>Projects</dt><dd>6</dd></div>`,
    `</dl>`,
    `</section>`,
    `<section class="home-progress" data-home-progress hidden>`,
    `<div><p class="eyebrow">Continue</p><h2 data-continue-title>Pick up where you left off</h2></div>`,
    `<a class="btn btn-ghost" data-continue-link href="#">Continue →</a>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><h2>The path</h2><p>Thirteen modules, in the order you should learn them.</p></div>`,
    `<div class="module-list">${modules.map((module) => renderModuleCard(module, prefix)).join('')}</div>`,
    `</section>`,
    `<section class="home-section">`,
    `<div class="section-head"><h2>Reference and practice</h2></div>`,
    `<div class="link-rows">`,
    `<a class="link-row" href="${prefix}cookbook.html"><span><strong>PySpark Cookbook</strong><span>${cookbookCount} tested snippets for real data engineering work.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}cheat-sheet.html"><span><strong>Cheat sheet</strong><span>Every function and pattern on one page.</span></span><span>→</span></a>`,
    `<a class="link-row" href="${prefix}glossary.html"><span><strong>Glossary</strong><span>Spark terms in plain English.</span></span><span>→</span></a>`,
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

  // Copy rendered videos when they exist.
  let videoCount = 0;
  const videoSrc = path.join(ROOT, 'videos', 'rendered');
  if (fs.existsSync(videoSrc)) {
    ensureDir(path.join(DIST, 'assets', 'videos'));
    for (const file of fs.readdirSync(videoSrc).filter((f) => f.endsWith('.mp4'))) {
      fs.copyFileSync(path.join(videoSrc, file), path.join(DIST, 'assets', 'videos', file));
      videoCount += 1;
    }
  }

  const modules = loadLessons();
  const cookbook = await loadCookbook();
  const glossary = await loadGlossary();
  const lessons = allLessons(modules);

  if (!lessons.length) {
    console.warn('Warning: no lessons found yet under content/lessons/.');
  }

  // Course data used by the client for navigation and progress.
  const courseData = {
    siteTitle: site.title,
    modules: modules.map((module) => ({
      id: module.id,
      slug: module.slug,
      title: module.title,
      lessons: module.lessons.map((lesson) => ({
        slug: lesson.slug,
        key: lesson.key,
        title: lesson.title,
        url: lesson.url,
        moduleId: module.id,
        moduleTitle: module.title,
        moduleSlug: module.slug,
      })),
    })),
    totalLessons: lessons.length,
    cookbookExamples: cookbook.examples.length,
    glossaryTerms: glossary.length,
  };

  const cookbookCount = cookbook.examples.length;

  // Generate the client data files before rendering any page, so their exact
  // contents can be hashed into ASSET_VERSION and written verbatim below.
  // They only depend on modules/cookbook/glossary, all already loaded.
  const courseDataJs = `window.COURSE = ${safeJson(courseData)};\n`;
  const searchIndexJs = `window.SEARCH_INDEX = ${safeJson(buildSearchIndex(modules, cookbook, glossary))};\n`;
  const versionHash = createHash('sha256');
  versionHash.update(read(path.join(SRC, 'assets', 'css', 'site.css')));
  versionHash.update(appJsText);
  versionHash.update(courseDataJs);
  versionHash.update(searchIndexJs);
  ASSET_VERSION = versionHash.digest('hex').slice(0, 10);

  // Lesson pages.
  for (const module of modules) {
    for (const lesson of module.lessons) {
      const prefix = prefixFor(lesson.url);
      const nav = renderNav(modules, lesson.url, prefix, cookbookCount);
      write(path.join(DIST, lesson.url), renderLesson(lesson, modules, nav, prefix, engine));
    }
  }

  // Home, cookbook, glossary and cheat sheet.
  write(
    path.join(DIST, 'index.html'),
    renderHome(modules, renderNav(modules, '', '', cookbookCount), '', cookbookCount, videoCount),
  );
  write(
    path.join(DIST, 'cookbook.html'),
    renderCookbook(cookbook, renderNav(modules, 'cookbook.html', '', cookbookCount), '', engine),
  );
  write(
    path.join(DIST, 'glossary.html'),
    renderGlossary(glossary, renderNav(modules, 'glossary.html', '', cookbookCount)),
  );
  write(
    path.join(DIST, 'bookmarks.html'),
    renderBookmarks(renderNav(modules, 'bookmarks.html', '', cookbookCount)),
  );
  write(
    path.join(DIST, 'cheat-sheet.html'),
    renderCheatSheet(renderNav(modules, 'cheat-sheet.html', '', cookbookCount), engine),
  );
  // GitHub Pages serves 404.html at the site root, so prefix = '' keeps
  // asset and navigation links relative to the root.
  write(path.join(DIST, '404.html'), renderNotFound(renderNav(modules, '', '', cookbookCount), ''));

  // Client data files (generated and hashed above; written verbatim).
  write(path.join(DIST, 'assets', 'js', 'course-data.js'), courseDataJs);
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
    `Built ${lessons.length} lessons, ${cookbook.examples.length} cookbook examples, ${glossary.length} glossary terms in ${seconds}s → dist/`,
  );
}

build().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
