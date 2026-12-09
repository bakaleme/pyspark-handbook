// Cookbook filtering: text search + category and difficulty filters.

function debounce(fn, delay = 120) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function initCookbook() {
  const list = document.querySelector('[data-cookbook-list]');
  if (!list) return;

  const cards = [...list.querySelectorAll('.cookbook-card')];
  const search = document.getElementById('cookbook-search');
  const count = document.querySelector('[data-cookbook-count]');
  const empty = document.querySelector('[data-cookbook-empty]');
  const categoryChips = [...document.querySelectorAll('[data-category-filters] .chip')];
  const difficultyChips = [...document.querySelectorAll('[data-difficulty-filters] .chip')];
  const clear = document.querySelector('[data-clear-filters]');

  const state = { query: '', category: 'all', difficulty: 'all' };

  const toggle = document.querySelector('[data-filter-toggle]');
  const panel = document.getElementById('cookbook-filters');
  const activeCount = document.querySelector('[data-filter-active-count]');

  toggle?.addEventListener('click', () => {
    const expanded = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(!expanded));
    if (panel) panel.hidden = expanded;
  });

  // Chips are toggle buttons: keep chip-active and aria-pressed in sync.
  // (The build emits no aria-pressed, so it is set here on init/select/clear.)
  const syncChips = (chips, key, value) => {
    chips.forEach((chip) => {
      const isActive = (chip.dataset[key] || 'all') === value;
      chip.classList.toggle('chip-active', isActive);
      chip.setAttribute('aria-pressed', String(isActive));
    });
  };

  const updateBadge = () => {
    const active = Number(state.category !== 'all') + Number(state.difficulty !== 'all');
    if (activeCount) {
      activeCount.hidden = active === 0;
      activeCount.textContent = String(active);
    }
  };

  const apply = () => {
    updateBadge();
    const query = state.query.trim().toLowerCase();
    let visible = 0;
    for (const card of cards) {
      const matches =
        (state.category === 'all' || card.dataset.category === state.category) &&
        (state.difficulty === 'all' || card.dataset.difficulty === state.difficulty) &&
        (!query || (card.dataset.search || '').includes(query));
      card.hidden = !matches;
      if (matches) visible += 1;
    }
    if (count) count.textContent = `${visible} example${visible === 1 ? '' : 's'}`;
    if (empty) empty.hidden = visible > 0;
  };

  search?.addEventListener(
    'input',
    debounce(() => {
      state.query = search.value;
      apply();
    }),
  );

  const wireChips = (chips, key) => {
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        state[key] = chip.dataset[key] || 'all';
        syncChips(chips, key, state[key]);
        apply();
      });
    });
    syncChips(chips, key, state[key]);
  };
  wireChips(categoryChips, 'category');
  wireChips(difficultyChips, 'difficulty');

  clear?.addEventListener('click', () => {
    state.query = '';
    state.category = 'all';
    state.difficulty = 'all';
    if (search) search.value = '';
    syncChips(categoryChips, 'category', 'all');
    syncChips(difficultyChips, 'difficulty', 'all');
    apply();
  });

  // Deep link: /cookbook.html#example-id
  if (window.location.hash) {
    const target = document.getElementById(window.location.hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView());
  }

  apply();
}
