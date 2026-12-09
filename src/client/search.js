// Command-palette style search over lessons, cookbook examples and glossary.
import MiniSearch from 'minisearch';

const KIND_LABELS = { lesson: 'Lesson', cookbook: 'Cookbook', glossary: 'Glossary' };

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function highlight(text, query) {
  const source = String(text || '');
  const needle = query.trim();
  if (!needle) return escapeHtml(source);
  const lower = source.toLowerCase();
  const target = needle.toLowerCase();
  const index = lower.indexOf(target);
  if (index === -1) return escapeHtml(source);

  const from = Math.max(0, index - 50);
  const to = Math.min(source.length, index + target.length + 110);
  const before = (from > 0 ? '…' : '') + source.slice(from, index);
  const match = source.slice(index, index + target.length);
  const after = source.slice(index + target.length, to) + (to < source.length ? '…' : '');
  return `${escapeHtml(before)}<mark>${escapeHtml(match)}</mark>${escapeHtml(after)}`;
}

export function initSearch() {
  const entries = window.SEARCH_INDEX || [];
  const overlay = document.querySelector('[data-search-overlay]');
  const input = document.getElementById('search-input');
  const resultsEl = document.querySelector('[data-search-results]');
  if (!overlay || !input || !resultsEl || !entries.length) return;

  const mini = new MiniSearch({
    fields: ['title', 'context', 'text'],
    storeFields: ['title', 'context', 'url', 'kind', 'text'],
    searchOptions: {
      boost: { title: 3, context: 1.5 },
      fuzzy: 0.2,
      prefix: true,
    },
  });
  mini.addAll(entries.map((entry, index) => ({ ...entry, id: index })));

  const root = window.SITE_ROOT || '';
  let results = [];
  let selected = 0;

  const render = (query) => {
    resultsEl.replaceChildren();
    selected = 0;

    if (!query.trim()) {
      results = [];
      const hint = document.createElement('p');
      hint.className = 'search-hint';
      hint.textContent = 'Type a topic, function name or error message.';
      resultsEl.append(hint);
      return;
    }

    results = mini.search(query).slice(0, 12);
    if (!results.length) {
      const empty = document.createElement('p');
      empty.className = 'search-no-results';
      empty.textContent = `No matches for “${query}”. Try a shorter term.`;
      resultsEl.append(empty);
      return;
    }

    results.forEach((result, index) => {
      const link = document.createElement('a');
      link.className = `search-result${index === selected ? ' is-selected' : ''}`;
      link.href = root + result.url;
      link.innerHTML = [
        `<span class="search-result-top"><span class="search-kind">${KIND_LABELS[result.kind] || result.kind}</span>`,
        `<span class="search-result-title">${escapeHtml(result.title)}</span></span>`,
        `<span class="search-result-context">${escapeHtml(result.context || '')}</span>`,
        `<span class="search-result-snippet">${highlight(result.text, query)}</span>`,
      ].join('');
      resultsEl.append(link);
    });
  };

  const move = (direction) => {
    if (!results.length) return;
    selected = (selected + direction + results.length) % results.length;
    [...resultsEl.querySelectorAll('.search-result')].forEach((element, index) => {
      element.classList.toggle('is-selected', index === selected);
      if (index === selected) element.scrollIntoView({ block: 'nearest' });
    });
  };

  const open = () => {
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = '';
    render('');
    requestAnimationFrame(() => input.focus());
  };

  const close = () => {
    overlay.hidden = true;
    document.body.style.overflow = '';
  };

  document.querySelectorAll('[data-search-open]').forEach((button) => {
    button.addEventListener('click', open);
  });
  document.querySelector('[data-search-close]')?.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  input.addEventListener('input', () => render(input.value));

  document.addEventListener('keydown', (event) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) || event.target.isContentEditable;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      overlay.hidden ? open() : close();
      return;
    }
    if (!typing && event.key === '/' && overlay.hidden) {
      event.preventDefault();
      open();
      return;
    }
    if (overlay.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (event.key === 'Enter' && results[selected]) {
      event.preventDefault();
      window.location.href = root + results[selected].url;
    }
  });
}
