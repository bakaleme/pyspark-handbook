// App entry point. All modules are small and independent.
import { initTheme } from './theme.js';
import { initNavDrawer, initCopyButtons } from './ui.js';
import { initProgress } from './progress.js';
import { initQuizzes, initScrollspy } from './lesson.js';
import { initCookbook } from './cookbook.js';
import { initGlossary } from './glossary.js';
import { initDiagrams } from './diagrams.js';
import { initVideos } from './video.js';
import { initSearch } from './search.js';

initTheme();
initNavDrawer();
initCopyButtons();
initProgress();
initQuizzes();
initScrollspy();
initCookbook();
initGlossary();
initDiagrams();
initVideos();
initSearch();
