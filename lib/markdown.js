// Markdown rendering built on marked + gray-matter, with hooks for the
// site's custom fenced blocks (quiz, exercise, diagram, output).
import { Marked } from 'marked';
import matter from 'gray-matter';

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function parseFrontmatter(source) {
  try {
    const parsed = matter(source);
    return { data: parsed.data, body: parsed.content };
  } catch (error) {
    // Authors often leave a colon inside an unquoted YAML scalar
    // ("title: Project 1: CSV to Parquet"). Quote those simple keys and retry
    // once; anything else is a genuine authoring error worth surfacing.
    const repaired = String(source).replace(
      /^(title|summary|videoCaption):\s+(?!["'])(.*: .*)$/gm,
      (_, key, value) => `${key}: "${value.replace(/"/g, "'")}"`,
    );
    if (repaired === source) throw error;
    const parsed = matter(repaired);
    return { data: parsed.data, body: parsed.content };
  }
}

const inlineParser = new Marked({ gfm: true });

/** Render a single line of Markdown inline (used by quiz options, titles...). */
export function renderInline(text) {
  return inlineParser.parseInline(String(text));
}

// Plain text of inline tokens (code spans contribute their code, links their
// link text). Used for heading ids and table-of-contents labels, where the
// raw Markdown source would leak backticks and other markup into the UI.
function plainText(tokens) {
  let out = '';
  for (const token of tokens || []) {
    if (Array.isArray(token.tokens)) out += plainText(token.tokens);
    else if (token.type !== 'html' && typeof token.text === 'string') out += token.text;
  }
  return out.trim();
}

/**
 * Create a Markdown renderer bound to the site's custom components.
 * @param {{ components?: Record<string, (source: string, ctx: {pageId: string, index: number}) => string> }} [options]
 */
export function createMarkdownRenderer({ components = {} } = {}) {
  return function renderMarkdown(markdown, options = {}) {
    const { toc, pageId = 'page' } = options;
    const usedIds = new Set();
    let blockIndex = 0;

    const marked = new Marked({ gfm: true, breaks: false });

    marked.use({
      renderer: {
        heading({ tokens, depth }) {
          const textHtml = this.parser.parseInline(tokens);
          const text = plainText(tokens);
          let id = slugify(text) || `section-${usedIds.size + 1}`;
          if (usedIds.has(id)) {
            let suffix = 2;
            while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
            id = `${id}-${suffix}`;
          }
          usedIds.add(id);
          if (toc && depth >= 2 && depth <= 3) toc.push({ level: depth, id, text });
          return (
            `<h${depth} id="${id}">${textHtml}` +
            `<a class="heading-anchor" href="#${id}" aria-label="Link to this section">#</a>` +
            `</h${depth}>\n`
          );
        },

        code({ text, lang }) {
          const language = (lang || 'text').split(/\s+/)[0].toLowerCase();
          const component = components[language];
          if (component) {
            return component(text, { pageId, index: blockIndex++ });
          }
          return components.code?.({ lang: language, code: text }) ?? '';
        },

        link({ href, title, tokens }) {
          const text = this.parser.parseInline(tokens);
          const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
          const external = /^https?:\/\//.test(href) && !href.includes('bakaleme');
          const rel = external ? ' target="_blank" rel="noopener noreferrer"' : '';
          return `<a href="${escapeHtml(href)}"${titleAttr}${rel}>${text}</a>`;
        },
      },
    });

    return marked.parse(markdown);
  };
}
