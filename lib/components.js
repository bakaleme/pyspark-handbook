// HTML component renderers used by the Markdown pipeline.
import { escapeHtml, renderInline } from './markdown.js';

const LANGUAGE_LABELS = {
  python: 'Python',
  py: 'Python',
  sql: 'SQL',
  scala: 'Scala',
  bash: 'Bash',
  shell: 'Shell',
  json: 'JSON',
  yaml: 'YAML',
  text: 'Text',
  csv: 'CSV',
  ini: 'Config',
};

export function outputBlock(code) {
  return [
    `<figure class="output-block">`,
    `<figcaption>Expected output</figcaption>`,
    `<pre><code>${escapeHtml(code)}</code></pre>`,
    `</figure>`,
  ].join('');
}

function parseJsonBlock(source, kind, ctx) {
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new Error(`Invalid JSON in ${kind} block on "${ctx.pageId}": ${error.message}`);
  }
}

/**
 * Build the site's custom block renderers. `highlight(lang, code)` comes from
 * Shiki; it returns a complete highlighted <pre> element.
 */
export function createComponents({ highlight }) {
  function codeBlock({ lang = 'text', code, label }) {
    const lines = String(code).split('\n');
    const gutter = lines.map((_, index) => index + 1).join('\n');
    const displayLabel = label || LANGUAGE_LABELS[lang] || lang;
    return [
      `<figure class="code-block" data-lang="${escapeHtml(lang)}">`,
      `<figcaption><span class="code-label">${escapeHtml(displayLabel)}</span>`,
      `<button class="copy-btn" type="button" aria-label="Copy code to clipboard">Copy</button></figcaption>`,
      `<div class="code-body">`,
      `<pre class="code-gutter" aria-hidden="true">${gutter}</pre>`,
      `<div class="code-highlight">${highlight(lang, code)}</div>`,
      `</div></figure>`,
    ].join('');
  }

  function quizBlock(source, ctx) {
    const quiz = parseJsonBlock(source, 'quiz', ctx);
    const id = `${ctx.pageId}-q${ctx.index}`;
    const options = (quiz.options || [])
      .map(
        (option, index) =>
          `<button type="button" class="quiz-option" data-index="${index}">` +
          `<span class="quiz-key">${String.fromCharCode(65 + index)}</span>` +
          `<span class="quiz-option-text">${renderInline(option)}</span></button>`,
      )
      .join('');
    return [
      `<section class="quiz" data-quiz-id="${escapeHtml(id)}" data-answer="${Number(quiz.answer)}" data-explanation="${escapeHtml(quiz.explanation || '')}">`,
      `<div class="quiz-head"><span class="eyebrow">Check yourself</span><span class="quiz-count">1 question</span></div>`,
      `<p class="quiz-question">${renderInline(quiz.question || '')}</p>`,
      `<div class="quiz-options" role="group" aria-label="Answer choices">${options}</div>`,
      `<div class="quiz-feedback" hidden></div>`,
      `</section>`,
    ].join('');
  }

  function exerciseBlock(source, ctx) {
    const exercise = parseJsonBlock(source, 'exercise', ctx);
    const starter = exercise.starter
      ? codeBlock({
          lang: exercise.language || 'python',
          code: exercise.starter,
          label: 'Starter code',
        })
      : '';
    const solution = exercise.solution
      ? [
          `<details class="solution"><summary>Show solution</summary>`,
          codeBlock({
            lang: exercise.language || 'python',
            code: exercise.solution,
            label: 'Solution',
          }),
          exercise.explanation
            ? `<p class="solution-note">${renderInline(exercise.explanation)}</p>`
            : '',
          `</details>`,
        ].join('')
      : '';
    return [
      `<details class="exercise" open>`,
      `<summary><span class="eyebrow">Practice</span><span>${renderInline(exercise.title || 'Exercise')}</span></summary>`,
      `<div class="exercise-body">`,
      exercise.prompt ? `<p>${renderInline(exercise.prompt)}</p>` : '',
      starter,
      solution,
      `</div></details>`,
    ].join('');
  }

  function diagramBlock(source) {
    let config = {};
    try {
      config = JSON.parse(source);
    } catch {
      config = { name: source.trim() };
    }
    const name = config.name || 'concept';
    return [
      `<figure class="diagram" data-diagram="${escapeHtml(name)}">`,
      config.caption ? `<figcaption>${renderInline(config.caption)}</figcaption>` : '',
      `<div class="diagram-stage" role="img" aria-label="${escapeHtml(config.alt || 'Animated concept diagram')}"></div>`,
      `<div class="diagram-controls">`,
      `<button type="button" class="diagram-prev" aria-label="Previous step">←</button>`,
      `<button type="button" class="diagram-play" aria-label="Play or pause animation">❚❚</button>`,
      `<button type="button" class="diagram-next" aria-label="Next step">→</button>`,
      `<span class="diagram-step-label">Step 1</span>`,
      `</div></figure>`,
    ].join('');
  }

  return {
    code: codeBlock,
    codeBlock,
    output: outputBlock,
    quiz: quizBlock,
    exercise: exerciseBlock,
    diagram: diagramBlock,
  };
}
