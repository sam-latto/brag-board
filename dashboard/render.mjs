// Puts the numbers, styles and script into one page that needs nothing else.
import { readFileSync } from 'node:fs';

/** The periods the page can switch between, in days. */
export const RANGES = [7, 30, 90];

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

const escapeHtml = (text) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function page(body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>Brag Board dashboard</title>
<style>${read('page.css')}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** `statsByRange` is what usage_stats() returned for each of RANGES. */
export function dashboardPage(statsByRange, madeAt) {
  // People name the games they add, so their text must not be able to end the script element.
  const data = JSON.stringify({ stats: statsByRange, madeAt: madeAt.toISOString() }).replaceAll('<', '\\u003c');
  return page(`<main id="dashboard"></main>
<div id="tooltip" role="status" hidden></div>
<script type="application/json" id="data">${data}</script>
<script type="module">${read('page.js')}</script>`);
}

/** A page with a message instead of numbers, and optionally some SQL to copy. */
export function messagePage(title, paragraphs, sql) {
  return page(`<main class="message">
<h1>${escapeHtml(title)}</h1>
${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
${sql ? `<pre>${escapeHtml(sql)}</pre>` : ''}
</main>`);
}
