// Glossary filtering.
export function initGlossary() {
  const input = document.getElementById('glossary-search');
  const list = document.querySelector('[data-glossary-list]');
  if (!input || !list) return;

  const entries = [...list.querySelectorAll('.glossary-entry')];
  const empty = document.querySelector('[data-glossary-empty]');

  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    let visible = 0;
    for (const entry of entries) {
      const matches = !query || (entry.dataset.search || '').includes(query);
      entry.hidden = !matches;
      if (matches) visible += 1;
    }
    if (empty) empty.hidden = visible > 0;
  });
}
