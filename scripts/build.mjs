import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Script } from 'node:vm';
import { validateData } from './validate-data.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES = Object.freeze([
  { id: 'home', file: 'index.html', url: '/', title: 'Boram Park | Graph Theory and Combinatorics' },
  { id: 'publications', file: 'publications.html', url: '/publications.html', title: 'Publications | Boram Park' },
  { id: 'profile', file: 'profile.html', url: '/profile.html', title: 'Academic Profile | Boram Park' },
  { id: 'education', file: 'education.html', url: '/education.html', title: 'Education & Students | Boram Park' },
  { id: 'cv', file: 'cv.html', url: '/cv.html', title: 'Curriculum Vitae | Boram Park' },
]);
const htmlEscape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** JSON remains inert even if a future title contains HTML or a closing script tag. */
export function inlineJson(data) {
  return JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, ch => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function replaceExactlyOnce(text, search, value, label) {
  const matches = typeof search === 'string' ? text.split(search).length - 1 : [...text.matchAll(new RegExp(search.source, 'g'))].length;
  if (matches !== 1) throw new Error(`Template ${label}: expected exactly one match, found ${matches}`);
  return text.replace(search, () => value);
}

/** Parse the actual delivered scripts, not just source substrings. */
export function checkHtmlSyntax(html, filename) {
  let scriptCount = 0;
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const [, attrs, code] = match;
    if (/\btype\s*=\s*["']application\/(?:ld\+)?json["']/i.test(attrs)) JSON.parse(code);
    else if (!/\bsrc\s*=/i.test(attrs)) {
      new Script(code, { filename: `${filename}:script-${++scriptCount}` });
    }
  }
  if (scriptCount !== 1) throw new Error(`${filename}: expected one shared application script, found ${scriptCount}`);
  // Handlers belong to the HTML markup, not HTML strings inside the script.
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  for (const [i, match] of [...markup.matchAll(/\bon[a-z]+\s*=\s*("([^"]*)"|'([^']*)')/gi)].entries()) {
    const code = (match[2] ?? match[3]).replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    new Script(`(function(event){${code}\n})`, { filename: `${filename}:handler-${i + 1}` });
  }
}

export function buildPages({ data, template, script, styles }) {
  validateData(data);
  new Script(script, { filename: 'application:content-model.js+site.js' });
  if (/<\/script\s*>/i.test(script)) throw new Error('Application sources must not contain an unescaped closing script tag');
  if (/<\/style\s*>/i.test(styles)) throw new Error('src/styles.css must not contain a closing style tag');
  let common = replaceExactlyOnce(template, '{{STYLES}}', styles.trimEnd(), 'styles placeholder');
  common = replaceExactlyOnce(common, '{{SITE_DATA}}', inlineJson(data), 'data placeholder');
  common = replaceExactlyOnce(common, '{{SCRIPT}}', script.trimEnd(), 'script placeholder');
  const result = {};
  for (const page of PAGES) {
    let html = common;
    const canonical = `https://borampark.com${page.url}`;
    html = replaceExactlyOnce(html, /<link rel="canonical" href="[^"]*"\/>/, `<link rel="canonical" href="${canonical}"/>`, 'canonical URL');
    html = replaceExactlyOnce(html, /<meta property="og:url" content="[^"]*"\/>/, `<meta property="og:url" content="${canonical}"/>`, 'Open Graph URL');
    html = replaceExactlyOnce(html, /<meta property="og:title" content="[^"]*"\/>/, `<meta property="og:title" content="${htmlEscape(page.title)} | SNU"/>`, 'Open Graph title');
    html = replaceExactlyOnce(html, /<title>[^<]*<\/title>/, `<title>${page.id === 'home' ? 'Boram Park' : htmlEscape(page.title) + ' | Seoul National University'}</title>`, 'document title');
    for (const section of PAGES) {
      const expression = new RegExp(`<section class="page"(?: hidden="")? id="${section.id}">`);
      html = replaceExactlyOnce(html, expression, `<section class="page"${section.id === page.id ? '' : ' hidden=""'} id="${section.id}">`, `section ${section.id}`);
    }
    checkHtmlSyntax(html, page.file);
    result[page.file] = html;
  }
  return result;
}

export async function readSources(dataFile = path.join(ROOT, 'data/site.json')) {
  const [data, template, contentModel, application, styles] = await Promise.all([
    readFile(dataFile, 'utf8'), readFile(path.join(ROOT, 'src/template.html'), 'utf8'),
    readFile(path.join(ROOT, 'src/content-model.js'), 'utf8'),
    readFile(path.join(ROOT, 'src/site.js'), 'utf8'), readFile(path.join(ROOT, 'src/styles.css'), 'utf8'),
  ]);
  new Script(contentModel, { filename: 'src/content-model.js' });
  new Script(application, { filename: 'src/site.js' });
  const script = `'use strict';\n${contentModel.trimEnd()}\n\n${application.trimEnd()}\n`;
  return { data: JSON.parse(data), template, script, styles };
}

async function main() {
  const args = process.argv.slice(2);
  let check = false, outDir = ROOT, dataFile = path.join(ROOT, 'data/site.json');
  while (args.length) {
    const arg = args.shift();
    if (arg === '--check') check = true;
    else if (arg === '--out-dir' || arg === '--data') {
      const value = args.shift();
      if (!value || value.startsWith('--')) throw new Error(`${arg} requires a path`);
      if (arg === '--out-dir') outDir = path.resolve(value); else dataFile = path.resolve(value);
    } else throw new Error(`Unknown option: ${arg}`);
  }
  const pages = buildPages(await readSources(dataFile));
  const stale = [];
  if (!check) await mkdir(outDir, { recursive: true });
  for (const [filename, html] of Object.entries(pages)) {
    const output = path.join(outDir, filename);
    if (check) {
      const current = await readFile(output, 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });
      if (current !== html) stale.push(filename);
    } else await writeFile(output, html);
  }
  if (stale.length) throw new Error(`Generated files are stale: ${stale.join(', ')}. Run npm run build and include the generated files in the same commit.`);
  if (!check && outDir !== ROOT) {
    for (const file of ['portrait.webp', 'favicon.png', 'snu-logo.png', 'robots.txt', 'sitemap.xml']) await copyFile(path.join(ROOT, file), path.join(outDir, file));
  }
  console.log(`${check ? 'Checked' : 'Built'} ${Object.keys(pages).length} pages: data valid, all JavaScript parsed, one shared source.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
