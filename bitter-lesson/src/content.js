// Parses content/source.md (verbatim essay) into a title block and paragraphs.
// Line 1-3: title, author, date. Everything after: paragraphs separated by blank lines.
export function parseSource(raw) {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const [title, author, date] = lines;
  const paras = lines
    .slice(3)
    .join('\n')
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return { title, author, date, paras };
}

// Display-only substitutions: LaTeX-style quotes/dashes/apostrophes become
// typographic characters. No words are changed.
export function typography(text) {
  return text
    .replace(/``/g, '“')
    .replace(/"/g, '”')
    .replace(/---/g, '—')
    .replace(/'/g, '’');
}
