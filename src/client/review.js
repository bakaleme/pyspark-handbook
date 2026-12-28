// Practice & review: a shuffled, mixed quiz built from every lesson's quiz.
// Retrieval practice + interleaving (see docs/LEARNING-DESIGN.md).
import { readProgress, updateProgress } from './storage.js';

const LETTERS = 'ABCDEFGH';

function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function scrollBehavior() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Render inline `code` spans in quiz text without trusting HTML.
function inline(parent, text) {
  for (const part of String(text).split(/(`[^`]+`)/g)) {
    if (!part) continue;
    if (part.length > 1 && part.startsWith('`') && part.endsWith('`')) {
      parent.append(make('code', '', part.slice(1, -1)));
    } else {
      parent.append(document.createTextNode(part));
    }
  }
  return parent;
}

export function initReview() {
  const app = document.querySelector('[data-review-app]');
  if (!app || !window.PRACTICE?.quizzes?.length) return;
  const quizzes = window.PRACTICE.quizzes;
  const byId = new Map(quizzes.map((quiz) => [quiz.id, quiz]));

  const launcher = app.querySelector('[data-review-launcher]');
  const runner = app.querySelector('[data-review-runner]');
  const results = app.querySelector('[data-review-results]');
  const scopeSelect = app.querySelector('[data-review-scope]');
  const startButton = app.querySelector('[data-review-start]');
  const progressLabel = app.querySelector('[data-review-progress-label]');
  const progressBar = app.querySelector('[data-review-progress-bar]');
  const scoreLabel = app.querySelector('[data-review-score]');
  const sourceLabel = app.querySelector('[data-review-source]');
  const questionLabel = app.querySelector('[data-review-question]');
  const optionsBox = app.querySelector('[data-review-options]');
  const feedbackBox = app.querySelector('[data-review-feedback]');
  const nextButton = app.querySelector('[data-review-next]');
  const quitButton = app.querySelector('[data-review-quit]');
  const missedSection = document.querySelector('[data-review-missed-section]');
  const missedBox = document.querySelector('[data-review-missed]');
  if (!launcher || !runner || !results || !scopeSelect || !startButton) return;

  let run = null;

  const root = window.SITE_ROOT || '';

  function filterQuizzes(scope) {
    if (scope.startsWith('stage-')) return quizzes.filter((quiz) => quiz.stageSlug === scope);
    if (scope.startsWith('module:')) {
      const slug = scope.slice('module:'.length);
      return quizzes.filter((quiz) => quiz.moduleSlug === slug);
    }
    return quizzes;
  }

  function selectedCount() {
    const checked = app.querySelector('input[name="review-count"]:checked');
    return checked ? Number(checked.value) : 10;
  }

  function showLauncher() {
    run = null;
    runner.hidden = true;
    results.hidden = true;
    launcher.hidden = false;
    renderMissed();
  }

  function startQuiz(scope, count, pool) {
    const poolQuestions = pool || filterQuizzes(scope);
    if (!poolQuestions.length) return;
    const questions = shuffle(poolQuestions).slice(0, Math.max(1, Math.min(count, poolQuestions.length)));
    run = { questions, index: 0, correct: 0, missed: [], answered: false };
    launcher.hidden = true;
    results.hidden = true;
    runner.hidden = false;
    renderQuestion();
  }

  function renderQuestion() {
    const question = run.questions[run.index];
    run.answered = false;
    progressLabel.textContent = `Question ${run.index + 1} of ${run.questions.length}`;
    progressBar.style.transform = `scaleX(${run.index / run.questions.length})`;
    scoreLabel.textContent = `${run.correct} correct`;
    sourceLabel.textContent = `${question.stageTitle} · ${question.moduleTitle} · ${question.lessonTitle}`;
    questionLabel.replaceChildren();
    inline(questionLabel, question.question);
    optionsBox.replaceChildren();
    question.options.forEach((option, optionIndex) => {
      const button = make('button', 'review-option');
      button.type = 'button';
      button.dataset.index = String(optionIndex);
      button.append(make('span', 'review-option-key', LETTERS[optionIndex] || String(optionIndex + 1)));
      const text = make('span', 'review-option-text');
      inline(text, option);
      button.append(text);
      button.addEventListener('click', () => answer(optionIndex));
      optionsBox.append(button);
    });
    feedbackBox.hidden = true;
    feedbackBox.replaceChildren();
    nextButton.hidden = true;
    nextButton.textContent = run.index === run.questions.length - 1 ? 'See results →' : 'Next question →';
  }

  function answer(choice) {
    if (run.answered) return;
    run.answered = true;
    const question = run.questions[run.index];
    const optionButtons = [...optionsBox.querySelectorAll('.review-option')];
    const correct = choice === question.answer;
    optionButtons.forEach((button, optionIndex) => {
      button.disabled = true;
      if (optionIndex === question.answer) button.classList.add('is-correct');
      else if (optionIndex === choice) button.classList.add('is-wrong');
    });
    if (correct) run.correct += 1;
    else run.missed.push({ quiz: question, choice });
    scoreLabel.textContent = `${run.correct} correct`;

    // Same id as the in-lesson quiz, so both views share one answer record.
    updateProgress((state) => {
      state.quizzes[question.id] = {
        choice,
        correct,
        at: new Date().toISOString(),
      };
    });
    renderStats();

    feedbackBox.hidden = false;
    feedbackBox.replaceChildren();
    feedbackBox.classList.toggle('is-correct', correct);
    feedbackBox.classList.toggle('is-wrong', !correct);
    feedbackBox.append(make('strong', '', correct ? 'Correct. ' : 'Not quite. '));
    const why = make('span', 'review-feedback-text');
    inline(why, question.explanation);
    feedbackBox.append(why);
    const lessonLink = make('a', 'review-lesson-link', 'Review this lesson →');
    lessonLink.href = root + question.lessonUrl;
    feedbackBox.append(lessonLink);

    nextButton.hidden = false;
    nextButton.focus();
  }

  function showResults() {
    runner.hidden = true;
    results.hidden = false;
    results.replaceChildren();
    const total = run.questions.length;
    const pct = Math.round((run.correct / total) * 100);
    const note =
      pct === 100
        ? 'All correct.'
        : pct >= 80
          ? 'Nearly there. Retry the ones you missed.'
          : pct >= 50
            ? 'Read the explanations, then retry the missed questions.'
            : 'Read each explanation, then retry the missed questions.';

    const card = make('div', 'review-result-card');
    card.append(make('p', 'eyebrow', 'Quiz complete'));
    const score = make('p', 'review-result-score');
    score.append(make('strong', '', String(run.correct)), document.createTextNode(` / ${total} correct`));
    card.append(score);
    card.append(make('p', 'review-result-note', note));
    const actions = make('div', 'review-result-actions');
    if (run.missed.length) {
      const retry = make('button', 'btn btn-primary', `Retry ${run.missed.length} missed ${run.missed.length === 1 ? 'question' : 'questions'}`);
      retry.type = 'button';
      retry.addEventListener('click', () => {
        const missedQuizzes = run.missed.map((item) => item.quiz);
        startQuiz(null, missedQuizzes.length, missedQuizzes);
      });
      actions.append(retry);
    }
    const again = make('button', 'btn btn-ghost', 'New quiz');
    again.type = 'button';
    again.addEventListener('click', showLauncher);
    actions.append(again);
    card.append(actions);
    results.append(card);

    if (run.missed.length) {
      const list = make('div', 'review-result-list');
      list.append(make('h3', '', `Questions to review (${run.missed.length})`));
      const ordered = make('ol', '');
      for (const item of run.missed) {
        const li = make('li', 'review-missed-item');
        const q = make('p', 'review-missed-q');
        inline(q, item.quiz.question);
        li.append(q);
        const answers = make('p', 'review-missed-a');
        answers.append(make('span', '', `Correct answer: ${LETTERS[item.quiz.answer]}. `));
        inline(answers, item.quiz.options[item.quiz.answer]);
        li.append(answers);
        const why = make('p', 'review-missed-why');
        inline(why, item.quiz.explanation);
        li.append(why);
        const link = make('a', 'review-lesson-link', `Review the lesson: ${item.quiz.lessonTitle} →`);
        link.href = root + item.quiz.lessonUrl;
        li.append(link);
        ordered.append(li);
      }
      list.append(ordered);
      results.append(list);
    }
    renderMissed();
    results.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }

  // Live practice stats: overall coverage and correct answers, plus one bar
  // per stage in the "Practice by stage" cards.
  function renderStats() {
    const state = readProgress();
    const answered = quizzes.filter((quiz) => Boolean(state.quizzes[quiz.id]));
    const correct = answered.filter((quiz) => state.quizzes[quiz.id].correct === true).length;
    const review = answered.length - correct;
    const setText = (selector, text) => {
      const node = document.querySelector(selector);
      if (node) node.textContent = text;
    };
    setText('[data-review-stat="answered"]', `${answered.length} / ${quizzes.length}`);
    setText('[data-review-stat="correct"]', String(correct));
    setText('[data-review-stat="review"]', String(review));
    const masteryBar = document.querySelector('[data-review-mastery-bar]');
    if (masteryBar) {
      masteryBar.style.transform = `scaleX(${quizzes.length ? answered.length / quizzes.length : 0})`;
    }
    for (const label of document.querySelectorAll('[data-quiz-progress]')) {
      const stageId = Number(label.dataset.quizProgress);
      const stageQuizzes = quizzes.filter((quiz) => quiz.stageId === stageId);
      const stageCorrect = stageQuizzes.filter((quiz) => state.quizzes[quiz.id]?.correct === true).length;
      label.textContent = `${stageCorrect} of ${stageQuizzes.length} correct`;
      const bar = document.querySelector(`[data-quiz-bar="${stageId}"]`);
      if (bar) {
        bar.style.transform = `scaleX(${stageQuizzes.length ? stageCorrect / stageQuizzes.length : 0})`;
      }
    }
  }

  function renderMissed() {
    renderStats();
    if (!missedSection || !missedBox) return;
    const state = readProgress();
    const missed = Object.entries(state.quizzes)
      .filter(([, record]) => record && record.correct === false)
      .map(([id]) => byId.get(id))
      .filter(Boolean);
    missedBox.replaceChildren();
    if (!missed.length) {
      missedSection.hidden = true;
      return;
    }
    missedSection.hidden = false;
    const unique = [...new Map(missed.map((quiz) => [quiz.id, quiz])).values()];
    const head = make('div', 'review-missed-head');
    const startMissed = make('button', 'btn btn-ghost btn-sm', `Practise these ${unique.length} ${unique.length === 1 ? 'question' : 'questions'} →`);
    startMissed.type = 'button';
    startMissed.addEventListener('click', () => {
      startQuiz(null, unique.length, unique);
      app.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
    });
    head.append(startMissed);
    missedBox.append(head);
    const rows = make('div', 'link-rows');
    for (const quiz of unique.slice(0, 12)) {
      const row = make('a', 'link-row review-missed-row');
      row.href = root + quiz.lessonUrl;
      const text = make('span');
      text.append(make('strong', '', quiz.lessonTitle));
      const q = make('span');
      inline(q, quiz.question);
      text.append(q);
      row.append(text, make('span', '', '→'));
      rows.append(row);
    }
    missedBox.append(rows);
  }

  startButton.addEventListener('click', () => {
    startQuiz(scopeSelect.value, selectedCount());
  });

  nextButton.addEventListener('click', () => {
    if (run.index < run.questions.length - 1) {
      run.index += 1;
      renderQuestion();
      optionsBox.querySelector('.review-option')?.focus();
    } else {
      showResults();
    }
  });

  quitButton?.addEventListener('click', showLauncher);

  // "Quiz me on this stage" buttons on the stage cards.
  document.querySelectorAll('[data-review-preset]').forEach((button) => {
    button.addEventListener('click', () => {
      const scope = button.dataset.reviewPreset;
      scopeSelect.value = scope;
      startQuiz(scope, selectedCount());
      app.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
      optionsBox.querySelector('.review-option')?.focus({ preventScroll: true });
    });
  });

  // Keyboard shortcuts while a quiz is running: 1-4 (or A-D) answers the
  // current question, Enter / ArrowRight moves on once it is answered.
  document.addEventListener('keydown', (event) => {
    if (!run || runner.hidden || event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (!run.answered) {
      const key = event.key.toUpperCase();
      let choice = -1;
      if (/^[1-9]$/.test(key)) choice = Number(key) - 1;
      else if (/^[A-H]$/.test(key)) choice = key.charCodeAt(0) - 65;
      const optionCount = run.questions[run.index].options.length;
      if (choice >= 0 && choice < optionCount) {
        event.preventDefault();
        answer(choice);
      }
    } else if (event.key === 'Enter' || event.key === 'ArrowRight') {
      if (event.target === nextButton) return; // the focused button handles Enter itself
      event.preventDefault();
      nextButton.click();
    }
  });

  // Preselect the scope from ?scope=stage-3 or ?scope=module:...
  try {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('scope');
    if (requested && [...scopeSelect.options].some((option) => option.value === requested)) {
      scopeSelect.value = requested;
    }
  } catch {
    // ignore malformed query strings
  }

  renderStats();
  renderMissed();
}
