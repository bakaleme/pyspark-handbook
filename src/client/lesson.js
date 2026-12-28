// Lesson behaviors: quizzes, the lesson map scrollspy, reading progress and
// the "teach it back" self-explanation box.
import { readProgress, updateProgress } from './storage.js';

const TEACH_BACK_KEY = 'pyspark-teachback-v1';

function readTeachBack() {
  try {
    return JSON.parse(localStorage.getItem(TEACH_BACK_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function writeTeachBack(map) {
  try {
    localStorage.setItem(TEACH_BACK_KEY, JSON.stringify(map));
  } catch {
    // Storage can be unavailable (private mode, quota). The box still works.
  }
}

export function initTeachBack() {
  const boxes = document.querySelectorAll('[data-teach-back]');
  if (!boxes.length) return;
  const notes = readTeachBack();
  boxes.forEach((box) => {
    const key = box.dataset.teachBack;
    const input = box.querySelector('[data-teach-input]');
    const status = box.querySelector('[data-teach-status]');
    const clear = box.querySelector('[data-teach-clear]');
    if (!input) return;
    if (notes[key]) {
      input.value = notes[key];
      if (status) status.textContent = 'Saved in this browser ✓';
    }
    let timer = null;
    input.addEventListener('input', () => {
      if (status) status.textContent = 'Saving…';
      clearTimeout(timer);
      timer = setTimeout(() => {
        const current = readTeachBack();
        if (input.value.trim()) current[key] = input.value;
        else delete current[key];
        writeTeachBack(current);
        if (status) status.textContent = input.value.trim() ? 'Saved in this browser ✓' : 'Write your explanation without looking back.';
      }, 300);
    });
    clear?.addEventListener('click', () => {
      input.value = '';
      const current = readTeachBack();
      delete current[key];
      writeTeachBack(current);
      if (status) status.textContent = 'Cleared.';
      input.focus();
    });
  });
}

export function initReadingProgress() {
  const bar = document.querySelector('[data-reading-progress]');
  const article = document.querySelector('[data-lesson]');
  if (!bar || !article) return;
  let ticking = false;
  const update = () => {
    ticking = false;
    const rect = article.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    const scrolled = Math.min(Math.max(-rect.top, 0), Math.max(total, 1));
    const ratio = total > 0 ? scrolled / total : 0;
    bar.style.transform = `scaleX(${Math.min(1, Math.max(0, ratio))})`;
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  update();
}

export function initQuizzes() {
  document.querySelectorAll('.quiz').forEach((quiz) => {
    const options = [...quiz.querySelectorAll('.quiz-option')];
    const answer = Number(quiz.dataset.answer);
    const explanation = quiz.dataset.explanation || '';
    const quizId = quiz.dataset.quizId;
    let answered = false;

    // Announce the verdict/explanation to screen readers when it appears.
    // (Options are already real <button>s — see lib/components.js quizBlock.)
    quiz.querySelector('.quiz-feedback')?.setAttribute('aria-live', 'polite');

    function resetQuiz() {
      answered = false;
      options.forEach((option) => {
        option.disabled = false;
        option.classList.remove('is-correct', 'is-wrong');
      });
      const feedback = quiz.querySelector('.quiz-feedback');
      if (feedback) {
        feedback.hidden = true;
        feedback.replaceChildren();
      }
      if (quizId) {
        updateProgress((state) => {
          delete state.quizzes[quizId];
        });
      }
    }

    function applyChoice(choice) {
      answered = true;
      // Disabling the focused option would drop focus to <body>; remember
      // it so focus can move to the retry button below. Restored (saved)
      // choices have no focused option, so they never steal focus.
      const hadFocus = options.includes(document.activeElement);

      options.forEach((candidate, index) => {
        candidate.disabled = true;
        if (index === answer) candidate.classList.add('is-correct');
        else if (index === choice) candidate.classList.add('is-wrong');
      });

      const feedback = quiz.querySelector('.quiz-feedback');
      if (feedback) {
        feedback.hidden = false;
        feedback.replaceChildren();
        const verdict = document.createElement('strong');
        verdict.textContent = choice === answer ? 'Correct. ' : 'Not quite. ';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'text-btn quiz-retry';
        retry.textContent = 'Try again';
        retry.addEventListener('click', () => {
          resetQuiz();
          // resetQuiz() removes this button (focus would be lost), so
          // return focus to the now-re-enabled first option.
          options[0]?.focus();
        });
        feedback.append(verdict, document.createTextNode(explanation), retry);
        if (hadFocus) retry.focus();
      }
    }

    options.forEach((option) => {
      option.addEventListener('click', () => {
        if (answered) return;
        const choice = Number(option.dataset.index);
        applyChoice(choice);

        if (quizId) {
          updateProgress((state) => {
            state.quizzes[quizId] = {
              choice,
              correct: choice === answer,
              at: new Date().toISOString(),
            };
          });
        }
      });
    });

    const saved = quizId ? readProgress().quizzes[quizId] : null;
    if (saved && Number.isInteger(Number(saved.choice))) {
      const choice = Number(saved.choice);
      if (choice >= 0 && choice < options.length) applyChoice(choice);
    }
  });
}

export function initScrollspy() {
  const links = [...document.querySelectorAll('.toc a')];
  if (!links.length) return;
  const byId = new Map(links.map((link) => [link.getAttribute('href').slice(1), link]));
  const headings = [...document.querySelectorAll('h2[id], h3[id]')].filter((heading) =>
    byId.has(heading.id),
  );
  if (!headings.length) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const threshold = 140;
    let current = headings[0];
    for (const heading of headings) {
      if (heading.getBoundingClientRect().top <= threshold) current = heading;
      else break;
    }
    links.forEach((link) => link.classList.remove('active'));
    if (current) byId.get(current.id)?.classList.add('active');
  };

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  update();
}
