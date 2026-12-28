// Course progress: lesson completion, bookmarks and "continue learning".
import { clearProgress, readProgress, updateProgress, writeProgress } from './storage.js';
import { toast } from './ui.js';

function lessonKey(lesson, module) {
  lesson.key ??= `${lesson.moduleSlug || module?.slug}/${lesson.slug}`;
  return lesson.key;
}

function lessonIndex() {
  const course = window.COURSE;
  if (!course?.modules) return new Map();
  return new Map(
    course.modules.flatMap((module) =>
      module.lessons.map((lesson) => [lessonKey(lesson, module), lesson]),
    ),
  );
}

function findLesson(id) {
  if (!id) return null;
  const index = lessonIndex();
  if (index.has(id)) return index.get(id);
  if (id.includes('/')) return null;
  // Legacy bare slug: only resolves when it names exactly one lesson.
  const matches = [...index.values()].filter((lesson) => lesson.slug === id);
  return matches.length === 1 ? matches[0] : null;
}

// One-time migration of legacy bare-slug keys to module-qualified keys.
// Ambiguous slugs (e.g. "shuffle" in two modules) cannot be attributed
// to one lesson, so those entries are dropped rather than guessed.
function migrateProgress(state) {
  const course = window.COURSE;
  if (!course?.modules) return state;
  const keysBySlug = new Map();
  for (const module of course.modules) {
    for (const lesson of module.lessons) {
      const key = lessonKey(lesson, module);
      if (!keysBySlug.has(lesson.slug)) keysBySlug.set(lesson.slug, []);
      keysBySlug.get(lesson.slug).push(key);
    }
  }
  const migrateMap = (map, isQuiz = false) => {
    for (const id of Object.keys(map)) {
      if (id.includes('/')) continue;
      const quizSuffix = isQuiz ? id.match(/-q\d+$/)?.[0] || '' : '';
      const slug = quizSuffix ? id.slice(0, -quizSuffix.length) : id;
      const keys = keysBySlug.get(slug);
      if (keys?.length === 1 && !(`${keys[0]}${quizSuffix}` in map)) {
        map[`${keys[0]}${quizSuffix}`] = map[id];
      }
      delete map[id];
    }
  };
  migrateMap(state.completed);
  migrateMap(state.bookmarks);
  migrateMap(state.quizzes, true);
  const last = state.lastVisited;
  if (last?.slug && !last.key) {
    const keys = keysBySlug.get(last.slug);
    if (keys?.length === 1) state.lastVisited = { ...last, key: keys[0] };
  }
  return state;
}

function refresh(state) {
  migrateProgress(state);
  const course = window.COURSE;
  const total = course?.totalLessons || 0;
  const done = course?.modules
    ? course.modules
        .flatMap((module) => module.lessons)
        .filter((lesson) => Boolean(state.completed[lesson.key])).length
    : Object.keys(state.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.querySelectorAll('[data-progress-ring]').forEach((ring) => {
    ring.style.setProperty('--pct', pct);
    const label = ring.querySelector('[data-progress-ring-label]');
    if (label) label.textContent = `${pct}%`;
  });
  document.querySelectorAll('[data-progress-done]').forEach((el) => {
    el.textContent = String(done);
  });
  document.querySelectorAll('[data-progress-total]').forEach((el) => {
    el.textContent = String(total);
  });

  document.querySelectorAll('[data-mark-complete]').forEach((button) => {
    const isDone = Boolean(state.completed[button.dataset.markComplete]);
    button.textContent = isDone ? button.dataset.labelDone : button.dataset.labelTodo;
    button.classList.toggle('is-done', isDone);
    // This button toggles completion on every click, like [data-bookmark]
    // below; expose that state instead of relying on the label alone.
    button.setAttribute('aria-pressed', String(isDone));
  });

  document.querySelectorAll('[data-bookmark]').forEach((button) => {
    const isOn = Boolean(state.bookmarks[button.dataset.bookmark]);
    button.setAttribute('aria-pressed', String(isOn));
    button.textContent = isOn ? '★ Bookmarked' : '☆ Bookmark lesson';
  });

  document.querySelectorAll('[data-lesson-link]').forEach((link) => {
    link.classList.toggle('is-complete', Boolean(state.completed[link.dataset.lessonLink]));
  });

  if (course?.modules) {
    const modulesBySlug = new Map(course.modules.map((module) => [module.slug, module]));
    document.querySelectorAll('[data-module-card]').forEach((card) => {
      const module = modulesBySlug.get(card.dataset.moduleCard);
      if (!module) return;
      const lessons = module.lessons || [];
      const total = lessons.length;
      const done = module.lessons.filter((lesson) => Boolean(state.completed[lesson.key])).length;
      const isComplete = total > 0 && done === total;
      card.classList.toggle('is-module-complete', isComplete);
      const count = card.querySelector('.module-count');
      if (!count || !total) return;
      if (done === 0) count.textContent = `${total} lessons`;
      else if (isComplete) count.textContent = `${total} / ${total} ✓`;
      else count.textContent = `${done} / ${total} done`;
    });
  }

  const bookmarkCount = Object.keys(state.bookmarks).length;
  document.querySelectorAll('[data-bookmark-count]').forEach((el) => {
    el.textContent = String(bookmarkCount);
  });

  // Stage progress: one bar/count per stage on the home, path, review and
  // sidebar views. Stages come from window.COURSE.stages.
  const stages = course?.stages || [];
  const stageStats = new Map();
  for (const stage of stages) {
    const stageLessons = (course.modules || [])
      .filter((module) => (stage.moduleIds || []).includes(module.id))
      .flatMap((module) => module.lessons || []);
    const doneInStage = stageLessons.filter((lesson) => Boolean(state.completed[lesson.key])).length;
    stageStats.set(stage.id, { done: doneInStage, total: stageLessons.length });
  }
  document.querySelectorAll('[data-stage-bar]').forEach((el) => {
    const stat = stageStats.get(Number(el.dataset.stageBar));
    if (!stat) return;
    const pct = stat.total ? Math.round((stat.done / stat.total) * 100) : 0;
    el.style.transform = `scaleX(${pct / 100})`;
    el.parentElement?.setAttribute('aria-label', `${stat.done} of ${stat.total} lessons done`);
  });
  document.querySelectorAll('[data-stage-count]').forEach((el) => {
    const stat = stageStats.get(Number(el.dataset.stageCount));
    if (stat) el.textContent = `${stat.done}/${stat.total}`;
  });
  document.querySelectorAll('[data-stage-progress-text]').forEach((el) => {
    const stat = stageStats.get(Number(el.dataset.stageProgressText));
    if (stat) el.textContent = `${stat.done} of ${stat.total} done`;
  });
  document.querySelectorAll('[data-stage-card]').forEach((card) => {
    const stat = stageStats.get(Number(card.dataset.stageCard));
    card.classList.toggle('is-stage-complete', Boolean(stat && stat.total && stat.done === stat.total));
    card.classList.toggle('is-stage-started', Boolean(stat && stat.done > 0));
  });
  document.querySelectorAll('[data-nav-progress]').forEach((el) => {
    el.style.transform = `scaleX(${pct / 100})`;
  });

  renderBookmarkList(state);
}

function renderBookmarkList(state) {
  const list = document.querySelector('[data-bookmarks-list]');
  if (!list) return;
  const empty = document.querySelector('[data-bookmarks-empty]');
  const keys = Object.keys(state.bookmarks);
  list.replaceChildren();
  if (empty) empty.hidden = keys.length > 0;
  for (const key of keys) {
    const lesson = findLesson(key);
    if (!lesson) continue;
    const link = document.createElement('a');
    link.className = 'link-row bookmark-row';
    link.href = (window.SITE_ROOT || '') + lesson.url;
    const text = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = lesson.title;
    const context = document.createElement('span');
    context.textContent = lesson.moduleTitle;
    text.append(title, context);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'text-btn';
    remove.dataset.removeBookmark = key;
    remove.textContent = 'Remove';
    link.append(text, remove);
    list.append(link);
  }
}

function initContinueLearning(state) {
  const card = document.querySelector('[data-home-progress]');
  if (!card) return;
  const last = state.lastVisited;
  const lesson = findLesson(last?.key || last?.slug);
  if (!lesson) return;
  card.hidden = false;
  const title = card.querySelector('[data-continue-title]');
  const link = card.querySelector('[data-continue-link]');
  if (title) title.textContent = lesson.title;
  if (link) link.href = (window.SITE_ROOT || '') + lesson.url;
}

function rememberVisit() {
  const page = document.body.dataset.page;
  if (!page || !document.querySelector('.lesson')) return;
  const lesson = findLesson(page);
  if (!lesson) return;
  updateProgress((state) => {
    state.lastVisited = { key: lesson.key, at: new Date().toISOString() };
  });
}

export function initProgress() {
  if (!window.COURSE) return;
  let state = migrateProgress(readProgress());
  writeProgress(state);
  refresh(state);
  initContinueLearning(state);
  rememberVisit();

  document.addEventListener('click', (event) => {
    const completeButton = event.target.closest('[data-mark-complete]');
    if (completeButton) {
      const key = completeButton.dataset.markComplete;
      state = updateProgress((next) => {
        if (next.completed[key]) delete next.completed[key];
        else next.completed[key] = new Date().toISOString();
      });
      refresh(state);
      toast(state.completed[key] ? 'Lesson marked complete' : 'Lesson marked incomplete');
      // "Mark complete & continue →" moves to the next lesson once marked.
      if (state.completed[key] && completeButton.dataset.continueHref) {
        window.location.href = completeButton.dataset.continueHref;
      }
      return;
    }

    const bookmarkButton = event.target.closest('[data-bookmark]');
    if (bookmarkButton) {
      const key = bookmarkButton.dataset.bookmark;
      state = updateProgress((next) => {
        if (next.bookmarks[key]) delete next.bookmarks[key];
        else next.bookmarks[key] = true;
      });
      refresh(state);
      toast(state.bookmarks[key] ? 'Bookmark added' : 'Bookmark removed');
      return;
    }

    if (event.target.closest('[data-reset-progress]')) {
      if (window.confirm('Reset all saved progress, bookmarks and quiz answers?')) {
        clearProgress();
        window.location.reload();
      }
      return;
    }

    const remove = event.target.closest('[data-remove-bookmark]');
    if (remove) {
      event.preventDefault();
      const key = remove.dataset.removeBookmark;
      state = updateProgress((next) => {
        delete next.bookmarks[key];
      });
      refresh(state);
      toast('Bookmark removed');
    }
  });
}
