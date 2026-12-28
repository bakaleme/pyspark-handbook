// Lesson behaviors: quizzes, the lesson map scrollspy and reading progress.
import { readProgress, updateProgress } from './storage.js';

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
