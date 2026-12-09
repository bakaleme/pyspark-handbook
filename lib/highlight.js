// Build-time syntax highlighting with Shiki (dual light/dark themes).
import { createHighlighter } from 'shiki';

const LANGUAGES = ['python', 'sql', 'bash', 'json', 'yaml', 'scala', 'markdown', 'text'];

const ALIASES = {
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  console: 'bash',
  js: 'text',
  javascript: 'text',
  ini: 'text',
  csv: 'text',
  xml: 'text',
  html: 'text',
  plaintext: 'text',
};

/**
 * Loads Shiki once and returns a `highlight(lang, code) -> html` function.
 * The generated HTML carries both themes; CSS switches on data-theme.
 */
export async function createCodeHighlighter() {
  const highlighter = await createHighlighter({
    themes: ['github-light', 'github-dark'],
    langs: LANGUAGES,
  });

  return function highlight(lang, code) {
    const requested = String(lang || 'text').split(/\s+/)[0].toLowerCase();
    const resolved = ALIASES[requested] || requested;
    const language = highlighter.getLoadedLanguages().includes(resolved) ? resolved : 'text';
    return highlighter.codeToHtml(String(code), {
      lang: language,
      themes: { light: 'github-light', dark: 'github-dark' },
      defaultColor: false,
    });
  };
}
