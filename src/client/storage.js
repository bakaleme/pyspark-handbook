// Small wrapper around localStorage. All learning progress lives under one key.
export const STORAGE_KEY = 'pyspark-progress-v1';

const EMPTY = () => ({
  completed: {},
  bookmarks: {},
  quizzes: {},
  lastVisited: null,
});

export function readProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY();
    const parsed = JSON.parse(raw);
    return { ...EMPTY(), ...parsed, completed: parsed.completed || {}, bookmarks: parsed.bookmarks || {}, quizzes: parsed.quizzes || {} };
  } catch {
    return EMPTY();
  }
}

export function writeProgress(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private mode, quota). The site still works.
  }
}

export function updateProgress(mutator) {
  const state = readProgress();
  mutator(state);
  writeProgress(state);
  return state;
}

export function clearProgress() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
