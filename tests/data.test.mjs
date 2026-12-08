import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPages, readSources, checkHtmlSyntax, PAGES } from '../scripts/build.mjs';
import { validateData } from '../scripts/validate-data.mjs';

const sources = await readSources();
const fresh = () => structuredClone(sources.data);

test('existing records satisfy the documented data contract', () => {
  assert.doesNotThrow(() => validateData(fresh()));
});

test('missing status, string years, and duplicated stable identifiers fail before publication', () => {
  for (const [mutate, message] of [
    [d => { delete d.papers[0].id; }, /\.id:/],
    [d => { d.papers[0].year = String(d.papers[0].year); }, /\.year:/],
    [d => { d.papers[0].key = d.papers[1].key; }, /duplicate key/],
    [d => { d.papers[0].id = d.papers[1].id; }, /duplicate publication number/],
    [d => { d.shortPublicationIds.push(999999); }, /shortPublicationIds/],
    [d => { d.shortPublicationIds.push(d.shortPublicationIds[0]); }, /duplicate selection/],
    [d => { d.papers[0].tags = ['Unrecognized topic']; }, /existing research topic/],
    [d => { d.papers[0].publishedDate = '2026-02-30'; }, /valid date/],
    [d => { d.profiles['Example author'] = 'javascript:alert(1)'; }, /http or https/],
  ]) {
    const data = fresh(); mutate(data);
    assert.throws(() => validateData(data), message);
  }
});

test('each entry point delivers the same program and content with its own metadata and visible section', () => {
  const pages = buildPages(sources);
  const scripts = new Set(), styles = new Set();
  for (const page of PAGES) {
    const html = pages[page.file];
    assert.match(html, new RegExp(`<section class="page" id="${page.id}">`));
    assert.equal([...html.matchAll(/<section class="page" id=/g)].length, 1);
    assert.ok(html.includes(`<link rel="canonical" href="https://borampark.com${page.url}"/>`));
    const data = JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(data, sources.data);
    scripts.add(html.match(/<script>\n([\s\S]*?)<\/script>/)[1]);
    styles.add(html.match(/<style>\n([\s\S]*?)<\/style>/)[1]);
  }
  assert.equal(scripts.size, 1);
  assert.equal(styles.size, 1);
});

test('malformed application JavaScript is rejected before generated pages can be written', () => {
  assert.throws(() => buildPages({ ...sources, script: `${sources.script}\n);return;}` }), SyntaxError);
  const pages = buildPages(sources);
  assert.throws(() => checkHtmlSyntax(pages['index.html'].replace("onerror=\"this.style.display='none'\"", 'onerror="if ()"'), 'broken-handler.html'), SyntaxError);
});

test('future content containing markup remains inert JSON and is preserved without truncation', () => {
  const data = fresh();
  const title = 'Example </script><script>alert("x")</script> & <em>text</em> \u2028';
  data.papers[0].title = title;
  const pages = buildPages({ ...sources, data });
  for (const html of Object.values(pages)) {
    assert.equal([...html.matchAll(/<script\b/g)].length, 3);
    assert.ok(!html.includes('<script>alert("x")</script>'));
    const embedded = JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(embedded.papers[0].title, title);
  }
});

test('new papers, short selections, and research activities propagate to every entry point from one edit', () => {
  const data = fresh();
  const newId = Math.max(...data.papers.map(p => p.id || 0)) + 1;
  data.papers.push({ id: newId, key: `paper-${newId}`, year: 2027, month: 1, title: 'Future update fixture', authors: ['Boram Park', 'Example Coauthor'], venue: 'Example Journal', detail: 'Accepted', tags: ['Graph Coloring'], arxiv: '', doi: '' });
  data.shortPublicationIds.unshift(newId);
  data.service.unshift(['Jan 2027', 'Future service fixture']);
  const pages = buildPages({ ...sources, data });
  for (const html of Object.values(pages)) {
    const embedded = JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(embedded.papers.some(p => p.key === `paper-${newId}`));
    assert.ok(embedded.shortPublicationIds.includes(newId));
    assert.deepEqual(embedded.service[0], ['Jan 2027', 'Future service fixture']);
  }
});

test('promoting a preprint preserves its permalink while validating its new publication number', () => {
  const data = fresh();
  const paper = data.papers.find(p => p.id === null);
  const stableKey = paper.key;
  paper.id = Math.max(...data.papers.map(p => p.id || 0)) + 1;
  paper.venue = 'Example Journal'; paper.detail = 'Accepted';
  data.shortPublicationIds.unshift(paper.id);
  assert.doesNotThrow(() => validateData(data));
  const pages = buildPages({ ...sources, data });
  const embedded = JSON.parse(pages['publications.html'].match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(embedded.papers.find(p => p.id === paper.id).key, stableKey);
});

test('announcing a preprint rejects stale pending state and manuscript labels', () => {
  const data = fresh();
  const paper = data.papers.find(p => p.id === null);
  const stableKey = paper.key;
  const firstSubmitted = paper.firstSubmitted;
  paper.arxiv = '';
  paper.arxivPending = true;
  paper.venue = 'Manuscript';
  assert.doesNotThrow(() => validateData(data));

  paper.arxiv = '2612.00001'; // Test fixture only; never written to the live dataset.
  assert.throws(() => validateData(data), /announced arXiv ID and arxivPending cannot both be set/);
  delete paper.arxivPending;
  assert.throws(() => validateData(data), /must not retain the Manuscript label/);
  paper.venue = 'arXiv preprint';
  assert.doesNotThrow(() => validateData(data));

  for (const html of Object.values(buildPages({ ...sources, data }))) {
    const embedded = JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    const announced = embedded.papers.find(p => p.key === stableKey);
    assert.equal(announced.arxiv, '2612.00001');
    assert.equal(announced.venue, 'arXiv preprint');
    assert.equal(announced.arxivPending, undefined);
    assert.equal(announced.firstSubmitted, firstSubmitted);
  }
});
