import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../dist-standalone');
const indexPath = resolve(outDir, 'index.html');

let html = await readFile(indexPath, 'utf8');

// Inline stylesheet link(s)
const cssMatches = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/gi)];
for (const match of cssMatches) {
  const href = match[1].replace(/^\.\//, '');
  const cssContent = await readFile(resolve(outDir, href), 'utf8');
  html = html.replace(match[0], () => `<style>${cssContent}</style>`);
}

// Inline script tag(s) and move to end of <body> so DOM root exists when IIFE runs
const scriptBlocks = [];
const scriptMatches = [...html.matchAll(/<script[^>]+src="([^"]+)"[^>]*><\/script>/gi)];
for (const match of scriptMatches) {
  const src = match[1].replace(/^\.\//, '');
  const jsContent = (await readFile(resolve(outDir, src), 'utf8')).replace(
    /<\/script>/gi,
    '<\\/script>'
  );
  html = html.replace(match[0], '');
  scriptBlocks.push(`<script>${jsContent}</script>`);
}

html = html.replace('</body>', () => `${scriptBlocks.join('\n')}\n</body>`);

const finalPath = resolve(outDir, 'earth-online.html');
await writeFile(finalPath, html, 'utf8');
await rm(resolve(outDir, 'assets'), { recursive: true, force: true });
await rm(indexPath, { force: true });

console.log(`[standalone] 已生成单文件离线版: ${finalPath}`);
