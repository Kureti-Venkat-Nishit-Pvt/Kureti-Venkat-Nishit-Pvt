// A local preview: the README in light and dark, side by side, at GitHub's README width.
//   node profile/preview.mjs   ->  http://localhost:4173/
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PORT = Number(process.env.PORT) || 4173;
const README_WIDTH = 830; // the README column on a GitHub profile page

/** The README's HTML with every <picture> pinned to one theme. */
function themed(readme, mode) {
  return readme
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<picture>[\s\S]*?<img src="([^"]+)-light\.svg"([^>]*)><\/picture>/g, (_, base, rest) => `<img src="/${base}-${mode}.svg"${rest}>`);
}

async function page() {
  const readme = await readFile(path.join(ROOT, 'README.md'), 'utf8');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile preview</title>
<style>
  body { margin: 0; font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f6f8fa; }
  header { padding: 16px 24px; display: flex; gap: 16px; align-items: baseline; flex-wrap: wrap; }
  header h1 { font-size: 16px; margin: 0; }
  header span { color: #57606a; }
  main { display: flex; gap: 24px; padding: 0 24px 48px; flex-wrap: wrap; justify-content: center; }
  .col { width: ${README_WIDTH}px; max-width: 100%; box-sizing: border-box; padding: 24px; border-radius: 6px; }
  .col h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; margin: 0 0 12px; }
  .light { background: #ffffff; border: 1px solid #d0d7de; color: #1f2328; }
  .dark { background: #0d1117; border: 1px solid #30363d; color: #e6edf3; }
  .col p { margin: 0 0 16px; }
  .col img { max-width: 100%; vertical-align: top; }
</style>
</head>
<body>
<header><h1>Profile README preview</h1><span>${README_WIDTH}px columns, as on github.com. Reload after re-rendering.</span></header>
<main>
  <section class="col light"><h2>Light</h2>${themed(readme, 'light')}</section>
  <section class="col dark"><h2>Dark</h2>${themed(readme, 'dark')}</section>
</main>
</body>
</html>`;
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(await page());
    }
    const file = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname)));
    if (!file.startsWith(path.join(ROOT, 'profile', 'cards') + path.sep) || !file.endsWith('.svg')) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Preview: http://localhost:${PORT}/`));
