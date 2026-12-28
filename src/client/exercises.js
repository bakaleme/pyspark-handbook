// Exercises page: filter the exercise list by stage.
export function initExercises() {
  const bar = document.querySelector('[data-ex-filters]');
  if (!bar) return;
  const sections = [...document.querySelectorAll('[data-ex-stage]')];
  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-ex-filter]');
    if (!button) return;
    const value = button.dataset.exFilter;
    for (const chip of bar.querySelectorAll('[data-ex-filter]')) {
      const active = chip === button;
      chip.classList.toggle('chip-active', active);
      chip.setAttribute('aria-pressed', String(active));
    }
    for (const section of sections) {
      section.hidden = value !== 'all' && section.dataset.exStage !== value;
    }
  });
}
