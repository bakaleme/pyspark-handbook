// Tests for the build pipeline and content integrity.
import { test, describe } from 'bun:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { parseFrontmatter, slugify, createMarkdownRenderer } from '../lib/markdown.js';
import { createComponents } from '../lib/components.js';
import { curriculum } from '../content/curriculum.js';
import { handleRequest } from '../serve.js';

const ROOT = path.resolve(import.meta.dir, '..');
const DIST = path.join(ROOT, 'dist');

describe('markdown helpers', () => {
  test('parseFrontmatter reads keys and arrays', () => {
    const { data, body } = parseFrontmatter(
      '---\ntitle: Hello\nminutes: 12\ntags: [a, b]\n---\n\nBody text',
    );
    assert.equal(data.title, 'Hello');
    assert.equal(data.minutes, 12);
    assert.deepEqual(data.tags, ['a', 'b']);
    assert.equal(body.trim(), 'Body text');
  });

  test('slugify is stable and URL safe', () => {
    assert.equal(slugify('select(), filter(), where()'), 'select-filter-where');
    assert.equal(slugify('What is it?'), 'what-is-it');
  });
});

describe('custom components', () => {
  const components = createComponents({ highlight: (_lang, code) => `<pre><code>${code}</code></pre>` });
  const render = createMarkdownRenderer({ components });

  test('quiz block renders options and answer', () => {
    const html = render('```quiz\n{"question":"Q?","options":["a","b"],"answer":1,"explanation":"because"}\n```');
    assert.match(html, /data-answer="1"/);
    assert.match(html, /quiz-option/);
    assert.match(html, /data-explanation="because"/);
  });

  test('invalid quiz JSON fails the build', () => {
    assert.throws(() => render('```quiz\nnot json\n```'), /Invalid JSON in quiz block/);
  });

  test('exercise block renders starter and solution', () => {
    const html = render('```exercise\n{"title":"T","prompt":"P","starter":"x = 1","solution":"x = 2"}\n```');
    assert.match(html, /Show solution/);
    assert.match(html, /exercise/);
  });

  test('table of contents is collected', () => {
    const toc = [];
    render('## One\n\ntext\n\n### Two\n', { toc });
    assert.deepEqual(toc.map((h) => h.text), ['One', 'Two']);
  });

  test('heading code spans contribute plain text to the toc and id', () => {
    const toc = [];
    const html = render('## Using `select()`\n\ntext\n', { toc });
    assert.deepEqual(toc.map((h) => h.text), ['Using select()']);
    assert.match(html, /<h2 id="using-select">/);
  });
});

describe('curriculum and lessons', () => {
  test('curriculum has 13 modules in order', () => {
    assert.equal(curriculum.length, 13);
    curriculum.forEach((module, index) => assert.equal(module.id, index + 1));
  });

  test('every lesson has frontmatter and a valid section structure', () => {
    // Two allowed formats: the short teacher-style format (new) and the
    // legacy 14-section template (lessons not migrated yet).
    const compact = ['What is it?', 'Example', 'How it works', 'Code', 'Common mistakes', 'Practice', 'Summary'];
    const legacy = [
      'What is it?',
      'Why do we need it?',
      'A simple real-world example',
      'How it works',
      'PySpark syntax',
      'Commonly used code',
      'Line-by-line explanation',
      'Sample input',
      'Expected output',
      'Common mistakes',
      'Performance tips',
      'Interview questions',
      'Practice exercises',
      'Summary',
    ];
    const missing = [];
    for (const module of curriculum) {
      const dir = path.join(ROOT, 'content', 'lessons', module.slug);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
        const raw = fs.readFileSync(path.join(dir, file), 'utf8');
        const { data, body } = parseFrontmatter(raw);
        if (!data.title) missing.push(`${file}: missing title`);
        const headings = [...body.matchAll(/^## (.+)$/gm)].map((match) => match[1].trim());
        const isCompact = JSON.stringify(headings) === JSON.stringify(compact);
        const isLegacy = JSON.stringify(headings) === JSON.stringify(legacy);
        if (!isCompact && !isLegacy) missing.push(`${file}: unexpected sections [${headings.join(', ')}]`);
        if (isCompact) {
          const code = body.split(/^## Code$/m)[1]?.split(/^## /m)[0] || '';
          if (!code.includes('```python')) missing.push(`${file}: Code needs a python code block`);
          if (!code.includes('| Line')) missing.push(`${file}: Code needs a line-by-line table`);
          const prose = body
            .replace(/```[\s\S]*?```/g, ' ')
            .split('\n')
            .filter((line) => !line.trim().startsWith('|'))
            .join('\n');
          const words = prose.split(/\s+/).filter(Boolean).length;
          if (words > 500) missing.push(`${file}: ${words} prose words (max 500)`);
        }
        if (!/```quiz/.test(body)) missing.push(`${file}: no quiz block`);
        if (!/```exercise/.test(body)) missing.push(`${file}: no exercise block`);
        if (/\bTODO\b|coming soon|lorem ipsum|placeholder text|placeholder lesson|\[placeholder\]/i.test(body)) {
          missing.push(`${file}: contains placeholder text`);
        }
      }
    }
    assert.deepEqual(missing, []);
  });

  test('no lesson re-pastes a python code block inside Line-by-line explanation', () => {
    const duplicated = [];
    for (const module of curriculum) {
      const dir = path.join(ROOT, 'content', 'lessons', module.slug);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
        const body = fs.readFileSync(path.join(dir, file), 'utf8');
        const match = body.match(/## Line-by-line explanation\n([\s\S]*?)\n## /);
        if (match && /```python\b/.test(match[1])) {
          duplicated.push(`${module.slug}/${file}`);
        }
      }
    }
    assert.deepEqual(duplicated, []);
  });

  test('every quiz and exercise block is valid JSON with the required fields', () => {
    const problems = [];
    for (const module of curriculum) {
      const dir = path.join(ROOT, 'content', 'lessons', module.slug);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
        const body = fs.readFileSync(path.join(dir, file), 'utf8');
        for (const match of body.matchAll(/```(quiz|exercise)\n([\s\S]*?)```/g)) {
          const [, kind, source] = match;
          let parsed;
          try {
            parsed = JSON.parse(source);
          } catch {
            problems.push(`${file}: invalid ${kind} JSON`);
            continue;
          }
          if (kind === 'quiz') {
            if (!parsed.question) problems.push(`${file}: quiz missing question`);
            if (!Array.isArray(parsed.options) || parsed.options.length < 2) {
              problems.push(`${file}: quiz needs at least two options`);
            }
            if (!Number.isInteger(parsed.answer) || parsed.answer < 0 || parsed.answer >= (parsed.options?.length || 0)) {
              problems.push(`${file}: quiz answer index out of range`);
            }
            if (!parsed.explanation) problems.push(`${file}: quiz missing explanation`);
          } else {
            if (!parsed.title) problems.push(`${file}: exercise missing title`);
            if (!parsed.solution) problems.push(`${file}: exercise missing solution`);
          }
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  test('diagram blocks only use implemented diagram names', () => {
    const implemented = [
      'spark-architecture',
      'lazy-evaluation',
      'partitions',
      'shuffle',
      'narrow-wide',
      'etl-pipeline',
      'broadcast-join',
      'repartition-coalesce',
    ];
    const unknown = [];
    for (const module of curriculum) {
      const dir = path.join(ROOT, 'content', 'lessons', module.slug);
      if (!fs.existsSync(dir)) continue;
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md'))) {
        const body = fs.readFileSync(path.join(dir, file), 'utf8');
        for (const match of body.matchAll(/```diagram\n([\s\S]*?)```/g)) {
          let config;
          try {
            config = JSON.parse(match[1]);
          } catch {
            config = { name: match[1].trim() };
          }
          if (!implemented.includes(config.name)) unknown.push(`${file}: ${config.name}`);
        }
      }
    }
    assert.deepEqual(unknown, []);
  });
});

describe('cookbook data', () => {
  test('examples have unique ids and required fields', async () => {
    const dir = path.join(ROOT, 'content', 'cookbook');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.js')) : [];
    assert.ok(files.length > 0, 'no cookbook files found');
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
    const ids = new Set();
    let total = 0;
    for (const file of files) {
      const mod = await import(path.join(dir, file));
      for (const example of mod.default.examples) {
        assert.ok(!ids.has(example.id), `duplicate id ${example.id}`);
        ids.add(example.id);
        total += 1;
        for (const key of required) {
          assert.ok(example[key], `${example.id || file}: missing required field "${key}"`);
        }
      }
    }
    assert.ok(total >= 150, `expected 150+ cookbook examples, found ${total}`);
  });

  test('code blocks do not repeat their imports', async () => {
    const dir = path.join(ROOT, 'content', 'cookbook');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.js')) : [];
    for (const file of files) {
      const mod = await import(path.join(dir, file));
      for (const example of mod.default.examples) {
        assert.ok(
          !/^\s*(from|import)\s+\S/m.test(example.code),
          `${example.id}: code must not contain import lines`,
        );
      }
    }
  });
});

describe('built site', () => {
  test('dist exists with core pages', () => {
    for (const page of [
      'index.html',
      'path.html',
      'review.html',
      'exercises.html',
      'databricks.html',
      'cookbook.html',
      'glossary.html',
      'cheat-sheet.html',
      'bookmarks.html',
      '.nojekyll',
    ]) {
      assert.ok(fs.existsSync(path.join(DIST, page)), `missing ${page}`);
    }
  });

  test('nested lesson pages set relative window.SITE_ROOT for subpath hosting', () => {
    const sample = path.join(DIST, 'lessons/01-python-basics/variables-and-data-types.html');
    const html = fs.readFileSync(sample, 'utf8');
    assert.ok(html.includes('window.SITE_ROOT = "../../";'), 'nested lesson missing SITE_ROOT');
  });

  test('built pages version css/js assets with a shared content hash', () => {
    const index = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
    const lesson = fs.readFileSync(
      path.join(DIST, 'lessons/01-python-basics/variables-and-data-types.html'),
      'utf8',
    );
    const version = (html, pattern, label) => {
      const match = html.match(pattern);
      assert.ok(match, `${label}: missing ?v=<10 hex chars> asset version`);
      return match[1];
    };
    const cssVersion = version(index, /site\.css\?v=([a-f0-9]{10})/, 'index.html site.css');
    assert.equal(version(index, /app\.js\?v=([a-f0-9]{10})/, 'index.html app.js'), cssVersion);
    assert.equal(
      version(index, /course-data\.js\?v=([a-f0-9]{10})/, 'index.html course-data.js'),
      cssVersion,
    );
    assert.equal(
      version(index, /search-index\.js\?v=([a-f0-9]{10})/, 'index.html search-index.js'),
      cssVersion,
    );
    assert.equal(
      version(index, /practice-data\.js\?v=([a-f0-9]{10})/, 'index.html practice-data.js'),
      cssVersion,
    );
    assert.equal(
      version(lesson, /site\.css\?v=([a-f0-9]{10})/, 'lesson site.css'),
      cssVersion,
      'lesson page site.css version must match index.html',
    );
    assert.equal(
      version(lesson, /app\.js\?v=([a-f0-9]{10})/, 'lesson app.js'),
      cssVersion,
      'lesson page app.js version must match index.html',
    );

    const hash = createHash('sha256');
    for (const file of [
      'assets/css/site.css',
      'assets/js/app.js',
      'assets/js/course-data.js',
      'assets/js/practice-data.js',
      'assets/js/search-index.js',
    ]) {
      hash.update(fs.readFileSync(path.join(DIST, file), 'utf8'));
    }
    assert.equal(
      cssVersion,
      hash.digest('hex').slice(0, 10),
      'asset version must be the first 10 hex chars of sha256(css+app.js+course-data+practice-data+search-index)',
    );
  });

  test('built pages include both sidebar toggles, the layout head script and the on-this-page id', () => {
    for (const page of [
      'index.html',
      'cookbook.html',
      'lessons/01-python-basics/variables-and-data-types.html',
    ]) {
      const html = fs.readFileSync(path.join(DIST, page), 'utf8');
      assert.ok(html.includes('menu-toggle'), `${page}: missing left sidebar toggle`);
      assert.ok(html.includes('aria-controls="course-nav"'), `${page}: left toggle must control course-nav`);
      assert.ok(html.includes('rail-toggle'), `${page}: missing right sidebar toggle`);
      assert.ok(html.includes('aria-controls="on-this-page"'), `${page}: right toggle must control on-this-page`);
      assert.ok(html.includes('id="on-this-page"'), `${page}: missing id="on-this-page" on the right aside`);
      assert.ok(html.includes('pyspark-layout-v1'), `${page}: missing pyspark-layout-v1 head script`);
      assert.ok(html.includes('left-collapsed'), `${page}: head script must apply left-collapsed`);
      assert.ok(html.includes('right-collapsed'), `${page}: head script must apply right-collapsed`);
    }
    const css = fs.readFileSync(path.join(DIST, 'assets/css/site.css'), 'utf8');
    assert.ok(css.includes('html.left-collapsed .sidebar-left'), 'CSS: missing html.left-collapsed .sidebar-left rule');
    assert.ok(css.includes('html.right-collapsed .sidebar-right'), 'CSS: missing html.right-collapsed .sidebar-right rule');
    assert.ok(css.includes('body:not(.with-rail) .rail-toggle'), 'CSS: right toggle must be hidden without a rail');
  });

  test('sidebar toggles are prominent and the right toggle is a slide-over at <=1120px', () => {
    const css = fs.readFileSync(path.join(DIST, 'assets/css/site.css'), 'utf8');
    const bundle = fs.readFileSync(path.join(DIST, 'assets/js/app.js'), 'utf8');
    const lesson = fs.readFileSync(
      path.join(DIST, 'lessons/01-python-basics/variables-and-data-types.html'),
      'utf8',
    );
    assert.ok(lesson.includes('title="Toggle course navigation"'), 'left toggle: missing title tooltip');
    assert.ok(lesson.includes('title="Toggle on-this-page panel"'), 'right toggle: missing title tooltip');

    // Both toggles get a bordered button look (no transition: all).
    const toggleBlock = css.match(/\.menu-toggle,\s*\.rail-toggle\s*\{([^}]*)\}/);
    assert.ok(toggleBlock, 'CSS: missing .menu-toggle, .rail-toggle rule');
    assert.match(toggleBlock[1], /border:\s*1px solid var\(--border\)/);
    assert.match(toggleBlock[1], /background:\s*transparent/);
    assert.ok(!toggleBlock[1].includes('transition: all'), 'toggle rule must not use transition: all');

    // Hover is gated behind a fine-pointer hover query.
    const hoverIndex = css.indexOf('@media (hover: hover) and (pointer: fine)');
    assert.ok(hoverIndex !== -1, 'CSS: missing hover gating media query');
    assert.match(
      css.slice(hoverIndex),
      /\.menu-toggle:hover,\s*\.rail-toggle:hover\s*\{[^}]*background:\s*var\(--panel-2\)[^}]*border-color:\s*var\(--border-strong\)/,
      'CSS: toggle hover must use panel-2 background and border-strong',
    );

    // The old ≤1120px hiding rule is gone: the rail toggle stays usable
    // there, but the rail itself is out of the grid until opened as overlay.
    assert.ok(
      !/\.topbar-actions\s+\.rail-toggle\s*\{[^}]*display:\s*none/.test(css),
      'CSS: rail toggle must not be display:none at <=1120px',
    );
    assert.match(
      css,
      /@media \(max-width: 1120px\)[\s\S]*?\.sidebar-right\s*\{\s*display:\s*none/,
      'CSS: rail must stay out of the grid at <=1120px when overlay is closed',
    );
    const overlayBlock = css.match(/html\.right-overlay-open\s+\.sidebar-right\s*\{([^}]*)\}/);
    assert.ok(overlayBlock, 'CSS: missing html.right-overlay-open .sidebar-right overlay rule');
    assert.match(overlayBlock[1], /display:\s*block/);
    assert.match(overlayBlock[1], /position:\s*fixed/);
    assert.match(overlayBlock[1], /top:\s*var\(--topbar-total\)/);
    assert.match(overlayBlock[1], /right:\s*0/);
    assert.match(overlayBlock[1], /bottom:\s*0/);
    assert.match(overlayBlock[1], /width:\s*min\(320px, 86vw\)/);
    assert.match(overlayBlock[1], /z-index:\s*47/);
    assert.match(overlayBlock[1], /background:\s*var\(--bg\)/);
    assert.match(overlayBlock[1], /border-left:\s*1px solid var\(--border-strong\)/);
    assert.match(overlayBlock[1], /box-shadow:\s*var\(--shadow-md\)/);
    assert.match(overlayBlock[1], /env\(safe-area-inset-bottom/);

    // Overlay toggle / scrim / breakpoint logic in the built bundle.
    assert.ok(bundle.includes('right-overlay-open'), 'bundle: missing right-overlay-open logic');
    assert.ok(bundle.includes('(max-width: 1120px)'), 'bundle: missing 1120px matchMedia logic');
    assert.ok(bundle.includes('Close on-this-page panel'), 'bundle: missing right toggle close label');
    assert.ok(bundle.includes('Open on-this-page panel'), 'bundle: missing right toggle open label');
  });

  test('client bundle and search index were generated', () => {
    assert.ok(fs.existsSync(path.join(DIST, 'assets/js/app.js')));
    assert.ok(fs.existsSync(path.join(DIST, 'assets/js/search-index.js')));
    assert.ok(fs.existsSync(path.join(DIST, 'assets/js/course-data.js')));
    // safeJson escapes "<" so generated JSON can never close a script tag.
    for (const file of ['assets/js/search-index.js', 'assets/js/course-data.js']) {
      assert.ok(
        !fs.readFileSync(path.join(DIST, file), 'utf8').includes('</script'),
        `${file} must not contain a literal </script>`,
      );
    }
  });

  test('every lesson in course-data has a unique module-qualified key', () => {
    const source = fs.readFileSync(path.join(DIST, 'assets/js/course-data.js'), 'utf8');
    const match = source.match(/window\.COURSE = (\{[\s\S]*\});?\s*$/);
    assert.ok(match, 'course-data.js does not assign window.COURSE');
    const course = JSON.parse(match[1]);
    const lessons = course.modules.flatMap((module) => module.lessons);
    assert.equal(lessons.length, 121);
    assert.equal(new Set(lessons.map((lesson) => lesson.key)).size, 121);
    for (const lesson of lessons) {
      assert.ok(lesson.key, `${lesson.slug}: missing key`);
      assert.equal(lesson.key, `${lesson.moduleSlug}/${lesson.slug}`);
    }
    // The duplicate-slug case that motivated module-qualified keys.
    const keys = lessons.map((lesson) => lesson.key);
    assert.ok(keys.includes('03-spark-architecture/shuffle'));
    assert.ok(keys.includes('09-performance-optimization/shuffle'));
  });

  test('no lesson page contains unrendered markdown fences', () => {
    const lessonDir = path.join(DIST, 'lessons');
    if (!fs.existsSync(lessonDir)) return;
    const bad = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) {
          const html = fs.readFileSync(full, 'utf8');
          if (html.includes('```quiz') || html.includes('```exercise')) bad.push(full);
        }
      }
    };
    walk(lessonDir);
    assert.deepEqual(bad, []);
  });
});

describe('learning path, lesson phases and review hub', () => {
  const readDist = (file) => fs.readFileSync(path.join(DIST, file), 'utf8');

  test('five stages cover all 13 modules exactly once', async () => {
    const { stages } = await import('../content/curriculum.js');
    assert.equal(stages.length, 5);
    const covered = stages.flatMap((stage) => stage.modules);
    assert.deepEqual([...covered].sort((a, b) => a - b), curriculum.map((module) => module.id));
    assert.equal(new Set(covered).size, covered.length);
    for (const stage of stages) {
      assert.ok(stage.title && stage.description, `${stage.slug}: missing title/description`);
      assert.ok(stage.outcomes.length >= 3, `${stage.slug}: needs at least 3 outcomes`);
    }
  });

  test('practice-data.js holds every lesson quiz with a unique id and valid answer', () => {
    const source = readDist('assets/js/practice-data.js');
    const match = source.match(/window\.PRACTICE = (\{[\s\S]*\});?\s*$/);
    assert.ok(match, 'practice-data.js does not assign window.PRACTICE');
    const { quizzes, exercises } = JSON.parse(match[1]);
    assert.equal(quizzes.length, 121);
    assert.equal(new Set(quizzes.map((quiz) => quiz.id)).size, 121);
    for (const quiz of quizzes) {
      assert.ok(quiz.id.endsWith(`-q${quiz.id.split('-q').pop()}`), `${quiz.id}: unexpected id`);
      assert.ok(quiz.question && quiz.explanation, `${quiz.id}: missing question/explanation`);
      assert.ok(Array.isArray(quiz.options) && quiz.options.length >= 2, `${quiz.id}: options`);
      assert.ok(Number.isInteger(quiz.answer) && quiz.answer >= 0 && quiz.answer < quiz.options.length);
      assert.ok(quiz.stageSlug && quiz.moduleSlug && quiz.lessonKey && quiz.lessonTitle, `${quiz.id}: missing context`);
      assert.ok(fs.existsSync(path.join(DIST, quiz.lessonUrl)), `${quiz.id}: lessonUrl does not exist`);
    }
    assert.equal(exercises.length, 121);
    assert.equal(new Set(exercises.map((exercise) => exercise.id)).size, 121);
    for (const exercise of exercises) {
      assert.ok(exercise.title && exercise.prompt && exercise.starter && exercise.solution, `${exercise.id}: missing fields`);
      assert.ok(exercise.stageId && exercise.stageSlug && exercise.lessonKey && exercise.lessonTitle, `${exercise.id}: missing context`);
      assert.ok(fs.existsSync(path.join(DIST, exercise.lessonUrl)), `${exercise.id}: lessonUrl does not exist`);
    }
  });

  test('practice quiz ids match the data-quiz-id rendered in lesson pages', () => {
    const source = readDist('assets/js/practice-data.js');
    const { quizzes } = JSON.parse(source.match(/window\.PRACTICE = (\{[\s\S]*\});?\s*$/)[1]);
    const mismatches = [];
    for (const quiz of quizzes) {
      const html = readDist(quiz.lessonUrl);
      if (!html.includes(`data-quiz-id="${quiz.id}"`)) mismatches.push(quiz.id);
    }
    assert.deepEqual(mismatches, []);
  });

  test('every lesson page has four phase banners, a key idea and a lesson map', () => {
    const lessons = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) lessons.push(full);
      }
    };
    walk(path.join(DIST, 'lessons'));
    assert.equal(lessons.length, 121);
    const bad = [];
    for (const file of lessons) {
      const html = fs.readFileSync(file, 'utf8');
      const phases = (html.match(/class="phase-banner"/g) || []).length;
      const mapGroups = (html.match(/class="map-group"/g) || []).length;
      if (phases !== 4) bad.push(`${path.relative(DIST, file)}: ${phases} phases`);
      if (mapGroups !== 4) bad.push(`${path.relative(DIST, file)}: ${mapGroups} map groups`);
      if (!html.includes('class="lesson-keyidea"')) bad.push(`${path.relative(DIST, file)}: no key idea`);
      if (!html.includes('data-reading-progress')) bad.push(`${path.relative(DIST, file)}: no reading progress`);
    }
    assert.deepEqual(bad, []);
  });

  test('home page presents the five stages and the learning loop', () => {
    const html = readDist('index.html');
    assert.equal((html.match(/class="stage-step"/g) || []).length, 5);
    assert.ok(html.includes('class="hero-card"'), 'home: missing learning-loop card');
    assert.ok(html.includes('class="link-rows"'), 'home: missing practice and reference links');
    for (const label of ['Foundations', 'How Spark works', 'Everyday PySpark', 'Real data at scale', 'Job ready']) {
      assert.ok(html.includes(label), `home: missing stage "${label}"`);
    }
  });

  test('path.html is the full course map with every lesson linked', () => {
    const html = readDist('path.html');
    assert.equal((html.match(/class="stage-step"/g) || []).length, 5);
    assert.equal((html.match(/class="path-lesson"/g) || []).length, 121);
    assert.ok(html.includes('id="stage-1"') && html.includes('id="stage-5"'));
    assert.ok(html.includes('data-stage-progress-text="1"'));
  });

  test('review.html exposes the quiz runner hooks and scope selector', () => {
    const html = readDist('review.html');
    for (const hook of [
      'data-review-app',
      'data-review-scope',
      'data-review-start',
      'data-review-runner',
      'data-review-options',
      'data-review-results',
      'data-review-missed-section',
      'data-review-stat="answered"',
      'data-review-stat="correct"',
      'data-review-stat="review"',
      'data-review-mastery-bar',
      'data-quiz-progress="1"',
      'data-quiz-bar="1"',
    ]) {
      assert.ok(html.includes(hook), `review: missing ${hook}`);
    }
    assert.ok(html.includes('data-review-preset="stage-1"'));
    assert.ok(html.includes('review-keys'), 'review: missing keyboard hint');
    assert.equal((html.match(/class="review-stage([ "])/g) || []).length, 5);
  });

  test('exercises.html lists all 121 coding exercises with starters and solutions', () => {
    const html = readDist('exercises.html');
    assert.equal((html.match(/class="ex-card"/g) || []).length, 121);
    assert.equal((html.match(/class="ex-stage"/g) || []).length, 5);
    assert.equal((html.match(/class="ex-solution"/g) || []).length, 121);
    assert.ok(html.includes('data-ex-stage="1"') && html.includes('data-ex-stage="5"'));
    assert.equal((html.match(/data-ex-filter=/g) || []).length, 6);
    assert.ok(html.includes('href="lessons/'), 'exercise cards should link to their lesson');
    assert.ok(fs.readFileSync(path.join(DIST, 'assets/js/app.js'), 'utf8').includes('ex-filter'));
  });

  test('navigation and search expose the exercises page', () => {
    const home = readDist('index.html');
    assert.ok(home.includes('href="exercises.html"'), 'home missing exercises link');
    assert.ok(home.includes('>Exercises<'), 'sidebar missing exercises link');
    const review = readDist('review.html');
    assert.ok(review.includes('href="exercises.html"'), 'review page missing exercises link');
    const source = readDist('assets/js/search-index.js');
    const entries = JSON.parse(source.match(/window\.SEARCH_INDEX = (\[[\s\S]*\]);?\s*$/)[1]);
    assert.ok(entries.some((item) => item.url === 'exercises.html' && item.kind === 'page'));
  });

  test('lesson videos sit inside the "See how it works" phase', () => {
    const html = readDist('lessons/09-performance-optimization/cache-vs-persist.html');
    const how = html.indexOf('id="how-it-works"');
    const video = html.indexOf('class="lesson-video"');
    const buildPhase = html.indexOf('data-phase="build"');
    assert.ok(how !== -1 && video > how && buildPhase > video, 'video must sit after How it works and before Write the code');
    assert.ok(html.indexOf('data-phase="see"') < video);
    const plain = readDist('lessons/09-performance-optimization/common-performance-mistakes.html');
    assert.ok(!plain.includes('class="lesson-video"'), 'lesson without a video must not render a player');
  });

  test('active lesson link exposes aria-current and search indexes the new pages', () => {
    const html = readDist('lessons/04-pyspark-fundamentals/select-filter-where.html');
    assert.ok(html.includes('aria-current="page"'), 'active lesson link needs aria-current');
    const source = readDist('assets/js/search-index.js');
    const entries = JSON.parse(source.match(/window\.SEARCH_INDEX = (\[[\s\S]*\]);?\s*$/)[1]);
    for (const url of ['path.html', 'review.html']) {
      const entry = entries.find((item) => item.url === url && item.kind === 'page');
      assert.ok(entry, `search index missing ${url}`);
    }
  });

  test('sidebar groups modules under stage headings', () => {
    const html = readDist('lessons/04-pyspark-fundamentals/select-filter-where.html');
    assert.equal((html.match(/class="nav-stage([ "])/g) || []).length, 5);
    assert.ok(html.includes('data-stage-count="1"'));
    assert.ok(html.includes('data-stage-bar="1"'));
    assert.ok(html.includes('nav-stage is-current'));
  });
});

describe('videos and captions', () => {
  const readDist = (file) => fs.readFileSync(path.join(DIST, file), 'utf8');

  test('23 rendered videos are copied with WebVTT caption sidecars', () => {
    const dir = path.join(DIST, 'assets', 'videos');
    const mp4s = fs.readdirSync(dir).filter((file) => file.endsWith('.mp4'));
    const vtts = fs.readdirSync(dir).filter((file) => file.endsWith('.vtt'));
    assert.equal(mp4s.length, 23);
    assert.equal(vtts.length, 23);
    for (const file of vtts) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.ok(text.startsWith('WEBVTT\n'), `${file}: missing WEBVTT header`);
      assert.match(text, /\d\d:\d\d:\d\d\.\d\d\d --> \d\d:\d\d:\d\d\.\d\d\d/, `${file}: no cues`);
    }
  });

  test('every lesson video embeds its caption track', () => {
    const lessons = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) lessons.push(full);
      }
    };
    walk(path.join(DIST, 'lessons'));
    let videoLessons = 0;
    const problems = [];
    for (const file of lessons) {
      const html = fs.readFileSync(file, 'utf8');
      if (!html.includes('class="lesson-video"')) continue;
      videoLessons += 1;
      if (!/<track kind="captions" src="[^"]+\.vtt" srclang="en" label="English captions">/.test(html)) {
        problems.push(`${path.relative(DIST, file)}: missing caption track`);
      }
      if (!html.includes('data-chapters="[{')) problems.push(`${path.relative(DIST, file)}: missing chapters`);
    }
    assert.equal(videoLessons, 23);
    assert.deepEqual(problems, []);
  });

  test('new animations are attached to lessons that had no video before', () => {
    const pairs = [
      ['lessons/03-spark-architecture/narrow-vs-wide-transformations.html', 'narrow-vs-wide'],
      ['lessons/09-performance-optimization/cache-vs-persist.html', 'cache-vs-persist'],
      ['lessons/09-performance-optimization/predicate-pushdown.html', 'predicate-pushdown'],
      ['lessons/10-advanced-pyspark/structured-streaming.html', 'structured-streaming'],
    ];
    for (const [page, slug] of pairs) {
      const html = readDist(page);
      assert.ok(html.includes(`assets/videos/${slug}.mp4`), `${page}: missing ${slug}.mp4`);
      assert.ok(html.includes(`assets/videos/${slug}.vtt`), `${page}: missing ${slug}.vtt`);
    }
  });
});

describe('Databricks interview guide', () => {
  const readDist = (file) => fs.readFileSync(path.join(DIST, file), 'utf8');

  test('index page lists all 11 guide modules', async () => {
    const { databricks } = await import('../content/curriculum.js');
    const html = readDist('databricks.html');
    assert.equal(databricks.modules.length, 11);
    assert.equal((html.match(/class="link-row db-row"/g) || []).length, 11);
    for (const entry of databricks.modules) {
      assert.ok(html.includes(`href="${entry.url}"`), `index missing ${entry.url}`);
      assert.ok(fs.existsSync(path.join(DIST, entry.url)), `missing ${entry.url}`);
    }
    assert.ok(html.includes('Shrey Gupta'));
  });

  test('module pages render the guide body, TOC and prev/next navigation', () => {
    const html = readDist('databricks/foundations.html');
    assert.ok(html.includes('<h1>Foundations</h1>'));
    assert.ok(html.includes('id="q1-what-is-databricks-in-one-line"'));
    assert.ok(html.includes('class="toc"'), 'missing on-this-page toc');
    assert.ok(html.includes('class="prev-next"'));
    const last = readDist('databricks/flashcards.html');
    assert.ok(last.includes('<h1>Flashcards</h1>'));
  });

  test('sidebar, top nav and search expose the Databricks guide', () => {
    const home = readDist('index.html');
    assert.ok(home.includes('href="databricks.html"'), 'home missing guide link');
    assert.ok(home.includes('class="top-link" href="databricks.html"'), 'top nav missing Databricks link');
    assert.ok(home.includes('class="nav-guide"'), 'sidebar missing guide module list');
    const module = readDist('databricks/foundations.html');
    assert.ok(module.includes('aria-current="page"'), 'active guide link needs aria-current');
    const source = readDist('assets/js/search-index.js');
    const entries = JSON.parse(source.match(/window\.SEARCH_INDEX = (\[[\s\S]*\]);?\s*$/)[1]);
    const guide = entries.filter((entry) => entry.kind === 'databricks');
    assert.ok(guide.length >= 12, `expected 12+ databricks search entries, found ${guide.length}`);
    assert.ok(guide.some((entry) => entry.url === 'databricks/delta-lake.html'));
  });
});

describe('link integrity', () => {
  test('all internal links and assets resolve', () => {
    const broken = [];
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.html')) {
          const html = fs.readFileSync(full, 'utf8');
          for (const match of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
            // Strip the ?v=<content-hash> cache-busting query before resolving.
            const href = match[1].split('?')[0];
            if (/^(https?:|data:|mailto:|javascript:)/.test(href) || !href) continue;
            const target = path.resolve(path.dirname(full), href);
            if (!fs.existsSync(target)) broken.push(`${path.relative(DIST, full)} -> ${href}`);
          }
        }
      }
    };
    walk(DIST);
    assert.deepEqual(broken, []);
  });
});

describe('PySpark 4.3 and Python 3.14 toolchain', () => {
  test('pyproject.toml and .python-version pin Python 3.14 and pyspark==4.3.0', () => {
    const pyproject = fs.readFileSync(path.join(ROOT, 'pyproject.toml'), 'utf8');
    const pyver = fs.readFileSync(path.join(ROOT, '.python-version'), 'utf8').trim();
    assert.equal(pyver, '3.14');
    assert.match(pyproject, /pyspark==4\.3\.0/);
    assert.match(pyproject, /requires-python\s*=\s*">=3\.11,<3\.15"/);
  });

  test('no cookbook code or imports use wildcard pyspark imports', async () => {
    const dir = path.join(ROOT, 'content', 'cookbook');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.js')) : [];
    for (const file of files) {
      const mod = await import(path.join(dir, file));
      for (const example of mod.default.examples) {
        assert.ok(
          !/from\s+pyspark\.sql\.(functions|types)\s+import\s+\*/.test(
            `${example.imports}\n${example.code}`,
          ),
          `${example.id}: avoid wildcard pyspark imports`,
        );
      }
    }
  });
});

describe('open-source hosting', () => {
  test('404 page exists and says Page not found', () => {
    const file = path.join(DIST, '404.html');
    assert.ok(fs.existsSync(file), 'missing dist/404.html');
    assert.match(fs.readFileSync(file, 'utf8'), /Page not found/);
  });

  test('LICENSE and GitHub Pages workflow exist', () => {
    const license = path.join(ROOT, 'LICENSE');
    assert.ok(fs.existsSync(license), 'missing LICENSE');
    assert.match(fs.readFileSync(license, 'utf8'), /MIT License/);
    assert.ok(
      fs.existsSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml')),
      'missing .github/workflows/deploy.yml',
    );
  });

  test('built pages include og:title and site footer', () => {
    for (const page of ['index.html', 'cookbook.html', '404.html']) {
      const html = fs.readFileSync(path.join(DIST, page), 'utf8');
      assert.ok(html.includes('og:title'), `${page}: missing og:title`);
      assert.ok(html.includes('class="site-footer"'), `${page}: missing site footer`);
    }
  });

  test('package.json and pyproject.toml use the pyspark-handbook project name', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'pyspark-handbook');
    const pyproject = fs.readFileSync(path.join(ROOT, 'pyproject.toml'), 'utf8');
    assert.match(pyproject, /^\[project\][\s\S]*?\nname\s*=\s*"pyspark-handbook"/m);
  });
});

describe('serve.js local preview server', () => {
  const videoFile = path.join(DIST, 'assets', 'videos', 'shuffle.mp4');
  const get = (pathname, init = {}) =>
    handleRequest(new Request(`http://localhost${pathname}`, init));

  test('serves files with Accept-Ranges advertised', async () => {
    const res = await get('/assets/videos/shuffle.mp4');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('accept-ranges'), 'bytes');
    assert.equal(res.headers.get('content-length'), String(fs.statSync(videoFile).size));
  });

  test('answers a bounded Range request with 206 and the exact bytes (MP4 seeking)', async () => {
    const size = fs.statSync(videoFile).size;
    const res = await get('/assets/videos/shuffle.mp4', { headers: { Range: 'bytes=0-99' } });
    assert.equal(res.status, 206);
    assert.equal(res.headers.get('content-range'), `bytes 0-99/${size}`);
    assert.equal(res.headers.get('content-length'), '100');
    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(body.length, 100);
    assert.ok(body.equals(fs.readFileSync(videoFile).subarray(0, 100)));
  });

  test('supports open-ended and suffix ranges', async () => {
    const size = fs.statSync(videoFile).size;
    const open = await get('/assets/videos/shuffle.mp4', {
      headers: { Range: `bytes=${size - 10}-` },
    });
    assert.equal(open.status, 206);
    assert.equal((await open.arrayBuffer()).byteLength, 10);

    const suffix = await get('/assets/videos/shuffle.mp4', { headers: { Range: 'bytes=-25' } });
    assert.equal(suffix.status, 206);
    assert.equal(suffix.headers.get('content-range'), `bytes ${size - 25}-${size - 1}/${size}`);
    assert.equal((await suffix.arrayBuffer()).byteLength, 25);
  });

  test('rejects unsatisfiable ranges with 416 and ignores malformed ones', async () => {
    const size = fs.statSync(videoFile).size;
    const res = await get('/assets/videos/shuffle.mp4', {
      headers: { Range: `bytes=${size + 100}-` },
    });
    assert.equal(res.status, 416);
    assert.equal(res.headers.get('content-range'), `bytes */${size}`);

    const malformed = await get('/assets/videos/shuffle.mp4', {
      headers: { Range: 'bytes=abc-def' },
    });
    assert.equal(malformed.status, 200);
  });

  test('missing pages serve dist/404.html with a real 404 status', async () => {
    const res = await get('/no-such-page.html');
    assert.equal(res.status, 404);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    assert.match(await res.text(), /Page not found/);
  });

  test('encoded traversal cannot escape dist/', async () => {
    const res = await get('/%2e%2e%2fserve.js');
    assert.equal(res.status, 404);
    assert.ok(!(await res.text()).includes('Tiny static file server'));
  });

  test('a sibling directory sharing the dist/ name prefix is not served', async () => {
    const evilDir = path.join(ROOT, 'dist-evil');
    fs.mkdirSync(evilDir, { recursive: true });
    try {
      fs.writeFileSync(path.join(evilDir, 'secret.txt'), 'TOP SECRET');
      const res = await get('/%2e%2e%2fdist-evil%2fsecret.txt');
      assert.equal(res.status, 404);
      assert.ok(!(await res.text()).includes('TOP SECRET'));
    } finally {
      fs.rmSync(evilDir, { recursive: true, force: true });
    }
  });

  test('malformed percent-encoding is a 400, not a crash', async () => {
    const res = await get('/%E0%A4%A');
    assert.equal(res.status, 400);
  });

  test('HEAD returns headers only and other methods are rejected', async () => {
    const head = await get('/assets/videos/shuffle.mp4', { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers.get('content-length'), String(fs.statSync(videoFile).size));
    assert.equal((await head.arrayBuffer()).byteLength, 0);

    const post = await get('/index.html', { method: 'POST' });
    assert.equal(post.status, 405);
  });
});

describe('collapsed-panel widening (site.css)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/assets/css/site.css'), 'utf8');

  test('default reading measure is unchanged (the caps are not simply removed)', () => {
    assert.match(css, /\.lesson\s*\{\s*max-width:\s*800px;/);
    assert.match(css, /\.lesson-body\s*\{\s*max-width:\s*75ch;/);
    assert.match(css, /\.page-home \.content\s*\{[^}]*max-width:\s*1080px;/);
    assert.match(css, /\.cookbook-list\s*\{\s*max-width:\s*900px;/);
  });

  test('one panel closed widens the lesson moderately', () => {
    assert.match(
      css,
      /html\.left-collapsed \.lesson,\s*html\.right-collapsed \.lesson\s*\{\s*max-width:\s*960px;/,
    );
    assert.match(
      css,
      /html\.left-collapsed \.lesson-body,\s*html\.right-collapsed \.lesson-body\s*\{\s*max-width:\s*95ch;/,
    );
  });

  test('both panels closed widen the lesson generously and drop the body cap', () => {
    assert.match(
      css,
      /html\.left-collapsed\.right-collapsed \.lesson\s*\{\s*max-width:\s*none;/,
    );
    assert.ok(!css.includes('1240px'), 'both-closed lesson must not be capped below the shell width');
    assert.match(
      css,
      /html\.left-collapsed\.right-collapsed \.lesson-body\s*\{\s*max-width:\s*none;/,
    );
    assert.match(
      css,
      /html\.left-collapsed\.right-collapsed \.content\s*\{\s*padding-left:\s*32px;\s*padding-right:\s*32px;/,
    );
    // Both-closed rules come after the single-closed rules.
    const single = css.indexOf('html.right-collapsed .lesson');
    const both = css.indexOf('html.left-collapsed.right-collapsed .lesson');
    assert.ok(single !== -1 && both !== -1 && both > single);
  });

  test('at <=1120px left-collapsed alone is full-width (rail is overlay-only there)', () => {
    const start = css.indexOf('@media (min-width: 901px) and (max-width: 1120px)');
    assert.ok(start !== -1, 'CSS: missing 901-1120px left-collapsed full-width block');
    const block = css.slice(start, css.indexOf('@media (max-width: 900px)', start));
    assert.match(block, /html\.left-collapsed \.lesson\s*\{\s*max-width:\s*none;/);
    assert.match(block, /html\.left-collapsed \.lesson-body\s*\{\s*max-width:\s*none;/);
    assert.match(
      block,
      /html\.left-collapsed \.content\s*\{\s*padding-left:\s*32px;\s*padding-right:\s*32px;/,
    );
    assert.ok(!/transition\s*:/.test(block), 'widening must be instant: no transition in the 901-1120px block');
    assert.ok(!block.includes('right-overlay-open'), 'right overlay state must not gate article width');
    // The block must come after the min-width: 901px widening block so its
    // equal-specificity rules win over the one-panel-closed 960px/95ch caps.
    const widening = css.indexOf('@media (min-width: 901px)');
    assert.ok(widening !== -1 && start > widening, '901-1120px block must follow the >=901px widening block');
    // Scoped with min-width: 901px, so <=900px drawer and <=640px 16px
    // .content padding keep their own rules below untouched.
    const mobile640 = css.slice(css.indexOf('@media (max-width: 640px)'));
    assert.match(mobile640, /\.content\s*\{\s*padding:\s*24px 16px/);
  });

  test('homepage and cookbook widen on left-collapsed alone (no rail toggle there)', () => {
    assert.match(css, /html\.left-collapsed \.page-home \.content\s*\{\s*max-width:\s*1320px;/);
    assert.match(css, /html\.left-collapsed \.cookbook-list\s*\{\s*max-width:\s*1200px;/);
    assert.match(css, /html\.left-collapsed \.cookbook-io\s*\{\s*max-width:\s*none;/);
  });

  test('widening is desktop-only and instant (no width/max-width transition)', () => {
    const start = css.indexOf('@media (min-width: 901px)');
    assert.ok(start !== -1, 'CSS: widening must be scoped to @media (min-width: 901px)');
    const block = css.slice(start, css.indexOf('.sidebar {', start));
    assert.ok(block.includes('html.left-collapsed.right-collapsed .lesson'));
    assert.ok(block.includes('html.left-collapsed.right-collapsed .lesson-body'));
    assert.ok(!/transition\s*:/.test(block), 'widening must be instant: no transition in the widening block');
    // Mobile keeps its own single-column rules: the <=900px block still
    // drops the lesson cap, and the desktop widening cannot leak into it.
    const mobile = css.slice(css.indexOf('@media (max-width: 900px)'));
    assert.match(mobile, /\.lesson\s*\{\s*max-width:\s*none;/);
    assert.ok(!mobile.slice(0, mobile.indexOf('@media (max-width: 640px)')).includes('1240px'));
  });
});

describe('code gutter alignment (site.css)', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/assets/css/site.css'), 'utf8');

  test('.code-gutter font metrics match the code pre rule exactly', () => {
    const gutterBlock = css.match(/\.code-gutter\s*\{([^}]*)\}/);
    assert.ok(gutterBlock, 'CSS: missing base .code-gutter rule');
    const codeBlock = css.match(/\.code-highlight pre,\s*\.code-block pre\.shiki\s*\{([^}]*)\}/);
    assert.ok(codeBlock, 'CSS: missing .code-highlight pre / .code-block pre.shiki rule');

    const metric = (block, property) => {
      const match = block[1].match(new RegExp(`${property}:\\s*([^;]+);`));
      assert.ok(match, `CSS: missing ${property} in rule:\n${block[0]}`);
      return match[1].trim();
    };

    // The gutter must declare exactly the code's metrics: any difference
    // accumulates per line and the numbers drift from their code lines.
    assert.equal(metric(gutterBlock, 'font-size'), '12.8px');
    assert.equal(metric(gutterBlock, 'line-height'), '1.65');
    assert.equal(metric(gutterBlock, 'font-size'), metric(codeBlock, 'font-size'));
    assert.equal(metric(gutterBlock, 'line-height'), metric(codeBlock, 'line-height'));

    // Existing gutter layout is preserved (only the font size changes).
    assert.match(gutterBlock[1], /padding:\s*15px 10px 15px 13px;/);
    assert.match(gutterBlock[1], /user-select:\s*none;/);
    assert.match(gutterBlock[1], /overflow:\s*hidden;/);
  });

  test('<=640px gutter stays hidden with metrics matching the 12px code size', () => {
    const mobile = css.slice(css.indexOf('@media (max-width: 640px)'));
    const gutterBlock = mobile.match(/\.code-gutter\s*\{([^}]*)\}/);
    assert.ok(gutterBlock, 'CSS: missing <=640px .code-gutter rule');
    assert.match(gutterBlock[1], /display:\s*none;/);
    assert.match(gutterBlock[1], /font-size:\s*12px;/);
    assert.match(gutterBlock[1], /line-height:\s*1\.65;/);
    const codeBlock = mobile.match(/\.code-highlight pre,\s*\.code-block pre\.shiki\s*\{([^}]*)\}/);
    assert.ok(codeBlock, 'CSS: missing <=640px code pre rule');
    assert.match(codeBlock[1], /font-size:\s*12px;/);
  });
});
