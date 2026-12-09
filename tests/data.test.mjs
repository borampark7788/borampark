import test from 'node:test';
import { Script } from 'node:vm';
import assert from 'node:assert/strict';
import { buildPages, readSources, checkHtmlSyntax, PAGES } from '../scripts/build.mjs';
import { validateData } from '../scripts/validate-data.mjs';

const sources = await readSources();
const fresh = () => structuredClone(sources.data);
const embeddedData = html => JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);

// Synthetic records exist only in memory. Tests never manufacture facts about
// the people listed on the live site.
function addCurrentStudent(data, suffix = 'one') {
  const personKey = `fixture-person-${suffix}`;
  data.people.push({key: personKey, name: 'Example Student', aliases: ['Example Alias']});
  const enrollment = {key: `fixture-enrollment-${suffix}`, personKey,
    institutionKey: data.studentInstitutionKey, degree: 'masters', status: 'current',
    startDate: '2027-03', endDate: null, thesisTitle: null};
  data.enrollments.push(enrollment);
  return enrollment;
}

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
    assert.deepEqual([...html.matchAll(/<title>(.*?)<\/title>/g)].map(match => match[1]), ['Boram Park']);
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
  const activity = {key: 'fixture-service', date: 'Jan 2027', description: 'Future service fixture'};
  data.service.unshift(activity);
  const pages = buildPages({ ...sources, data });
  for (const html of Object.values(pages)) {
    const embedded = JSON.parse(html.match(/<script id="site-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.ok(embedded.papers.some(p => p.key === `paper-${newId}`));
    assert.ok(embedded.shortPublicationIds.includes(newId));
    assert.deepEqual(embedded.service[0], activity);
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

test('schema version and named objects prevent accidental reuse of positional legacy records', () => {
  const old = fresh(); old.schemaVersion = 1;
  assert.throws(() => validateData(old), /migrate legacy data explicitly/);
  for (const collection of ['positions', 'degrees', 'awards', 'editorial', 'service', 'grants', 'seminarSeries', 'conferences', 'miniWorkshops', 'links', 'textbooks', 'talks']) {
    const data = fresh();
    data[collection].push(['2027', 'Positional fixture']);
    assert.throws(() => validateData(data), /positional arrays are not supported/);
  }
  for (const field of ['students', 'alumni']) {
    const data = fresh(); data[field] = [];
    assert.throws(() => validateData(data), new RegExp(`data\\.${field}: unknown field`));
  }
});

test('misspelled fields are rejected at the root and within every maintained record shape', () => {
  const cases = [
    d => { d.paper = []; },
    d => { d.papers[0].titel = 'Typo'; },
    d => { d.education[0].autor = 'Typo'; },
    d => { d.positions[0].descripton = 'Typo'; },
    d => { d.positions[0].details = [{key: 'fixture-detail', date: '2027', description: 'Valid', descrption: 'Typo'}]; },
    d => { d.links[0].lable = 'Typo'; },
    d => { d.textbooks[0].adress = 'Typo'; },
    d => { d.talks[0].evnet = 'Typo'; },
    d => { d.institutions[0].nmae = 'Typo'; },
    d => { d.people[0].alias = ['Typo']; },
    d => { addCurrentStudent(d).personKeey = 'Typo'; },
    d => { d.projectMemberships[0].endDtae = '2027'; },
  ];
  for (const mutate of cases) {
    const data = fresh(); mutate(data);
    assert.throws(() => validateData(data), /unknown field/);
  }
});

test('DOI case and arXiv revision suffixes cannot disguise a duplicate publication', () => {
  const doiData = fresh();
  doiData.papers[0].doi = '10.1234/Example.Article';
  doiData.papers[1].doi = '10.1234/example.article';
  assert.throws(() => validateData(doiData), /duplicate DOI/);
  const arxivData = fresh();
  arxivData.papers[0].arxiv = '2612.00001';
  arxivData.papers[1].arxiv = '2612.00001v2';
  assert.throws(() => validateData(arxivData), /duplicate arXiv ID/);
});

test('stable identity references distinguish people with the same name and reject missing targets', () => {
  const data = fresh();
  const first = addCurrentStudent(data, 'first');
  const second = addCurrentStudent(data, 'second');
  assert.equal(data.people.find(p => p.key === first.personKey).name, data.people.find(p => p.key === second.personKey).name);
  assert.notEqual(first.personKey, second.personKey);
  assert.doesNotThrow(() => validateData(data));
  for (const field of ['personKey', 'institutionKey']) {
    const invalid = structuredClone(data);
    invalid.enrollments.at(-1)[field] = 'fixture-missing';
    assert.throws(() => validateData(invalid), /unknown reference fixture-missing/);
  }
  const missingHeader = fresh(); missingHeader.studentInstitutionKey = 'fixture-missing';
  assert.throws(() => validateData(missingHeader), /studentInstitutionKey: unknown reference/);
});

test('duplicate stable keys and duplicate current degree records fail while legitimate concurrent roles remain allowed', () => {
  for (const collection of ['institutions', 'people', 'enrollments', 'projectMemberships', 'service', 'talks', 'links', 'textbooks']) {
    const data = fresh(); data[collection].push(structuredClone(data[collection][0]));
    assert.throws(() => validateData(data), /duplicate key/);
  }
  const duplicate = fresh();
  const enrollment = addCurrentStudent(duplicate);
  duplicate.enrollments.push({...enrollment, key: 'fixture-duplicate-enrollment'});
  assert.throws(() => validateData(duplicate), /duplicate current enrollment/);

  const concurrent = fresh();
  const graduate = addCurrentStudent(concurrent);
  graduate.status = 'graduated'; graduate.endDate = '2028';
  concurrent.projectMemberships.push({key: 'fixture-research-role', personKey: graduate.personKey,
    institutionKey: concurrent.studentInstitutionKey, status: 'active', startDate: '2028', endDate: null});
  assert.doesNotThrow(() => validateData(concurrent));
});

test('graduation and project completion require explicit status/date updates and preserve one person reference', () => {
  const data = fresh();
  const graduate = addCurrentStudent(data);
  const stableEnrollmentKey = graduate.key;
  graduate.status = 'graduated';
  assert.throws(() => validateData(data), /endDate: is required for a graduated student/);
  graduate.endDate = '2028-02';
  // An unknown thesis title stays null rather than becoming an invented title.
  assert.doesNotThrow(() => validateData(data));
  const project = {key: 'fixture-completing-project', personKey: graduate.personKey,
    institutionKey: data.studentInstitutionKey, status: 'active', startDate: '2028-03', endDate: null};
  data.projectMemberships.push(project);
  assert.doesNotThrow(() => validateData(data));
  project.status = 'past';
  assert.throws(() => validateData(data), /endDate: is required for a past project membership/);
  project.endDate = '2029-02';
  assert.doesNotThrow(() => validateData(data));
  for (const html of Object.values(buildPages({...sources, data}))) {
    const embedded = embeddedData(html);
    assert.equal(embedded.people.filter(p => p.key === graduate.personKey).length, 1);
    assert.equal(embedded.enrollments.find(e => e.key === stableEnrollmentKey).status, 'graduated');
    assert.equal(embedded.enrollments.find(e => e.key === stableEnrollmentKey).institutionKey, data.studentInstitutionKey);
    assert.equal(embedded.projectMemberships.find(p => p.key === project.key).status, 'past');
  }
});

test('current student/project status and institutional headings cannot contradict the underlying records', () => {
  const cases = [
    [d => { addCurrentStudent(d).endDate = '2028'; }, /must be null for a current student/],
    [d => { addCurrentStudent(d).thesisTitle = 'Not yet a completed thesis'; }, /must be null for a current student/],
    [d => { const e = addCurrentStudent(d); e.degree = 'phd'; }, /degree: must be one of/],
    [d => { const e = addCurrentStudent(d); e.status = 'alumni'; }, /status: must be one of/],
    [d => { d.institutions.push({key: 'fixture-other-school', name: 'Example Institution'}); addCurrentStudent(d).institutionKey = 'fixture-other-school'; }, /current student must belong to studentInstitutionKey/],
    [d => { d.projectMemberships[0].status = 'active'; d.projectMemberships[0].endDate = '2028'; }, /must be null for an active project membership/],
    [d => { d.institutions.push({key: 'fixture-other-school', name: 'Example Institution'}); d.projectMemberships[0].institutionKey = 'fixture-other-school'; d.projectMemberships[0].status = 'active'; d.projectMemberships[0].endDate = null; }, /active project member must belong to studentInstitutionKey/],
    [d => { d.talks[0].role = 'attendee'; }, /role: must be one of/],
  ];
  for (const [mutate, message] of cases) {
    const data = fresh(); mutate(data);
    assert.throws(() => validateData(data), message);
  }
});

test('partial dates preserve unknown precision and reject invalid calendars or certain reverse ranges', () => {
  for (const value of ['2027', '2027-03', '2028-02-29']) {
    const data = fresh(); addCurrentStudent(data).startDate = value;
    assert.doesNotThrow(() => validateData(data));
  }
  for (const value of ['27-03', '2027-3', '2027-00', '2027-13', '2027-02-29', '2027-04-31']) {
    const data = fresh(); addCurrentStudent(data).startDate = value;
    assert.throws(() => validateData(data), /startDate:/);
  }
  const unknown = fresh();
  const former = addCurrentStudent(unknown);
  former.status = 'graduated'; former.startDate = null; former.endDate = '2028';
  assert.doesNotThrow(() => validateData(unknown));
  former.status = 'inactive'; former.endDate = null;
  assert.doesNotThrow(() => validateData(unknown));
  former.status = 'graduated'; former.startDate = '2028-12'; former.endDate = '2028';
  assert.doesNotThrow(() => validateData(unknown));
  former.endDate = '2027';
  assert.throws(() => validateData(unknown), /endDate is earlier than startDate/);
});

test('optional verification metadata accepts public URLs and rejects unsafe or misspelled source fields', () => {
  const data = fresh();
  const enrollment = addCurrentStudent(data);
  for (const record of [data.papers[0], data.education[0], data.service[0], data.talks[0], enrollment, data.projectMemberships[0]]) {
    record.sourceUrls = ['https://example.org/verified-record'];
    record.verificationNote = 'Public-source fixture; no personal messages or credentials.';
  }
  assert.doesNotThrow(() => validateData(data));
  enrollment.sourceUrls = ['javascript:alert(1)'];
  assert.throws(() => validateData(data), /http or https/);
});

test('profile dates merge across collections by start date without mutating records', () => {
  const helper = sources.script.split("const D=JSON.parse")[0];
  const sort = new Script(helper + '\nnewestProfileRecords').runInNewContext();
  const first = [{date:'Oct 20–22, 2026', key:'oct20'}, {date:'2026 – present',key:'year'}, {date:'Sep 2014 – Aug 2025',key:'range'}];
  const second = [{date:'Mar 16–20, 2027 (scheduled)',key:'future'}, {date:'Oct 16, 2026',key:'oct16'}, {date:'Jan 2025',key:'jan'}];
  assert.deepEqual(Array.from(sort(first,second), r=>r.key), ['future','oct20','oct16','year','jan','range']);
  assert.equal(first[0].key,'oct20');
  const d = fresh();
  assert.equal(sort(d.editorial,d.service).length,d.editorial.length+d.service.length);
  assert.equal(sort(d.seminarSeries,d.conferences,d.miniWorkshops).length,d.seminarSeries.length+d.conferences.length+d.miniWorkshops.length);
});

test('website-only seminar pin and oldest-first CV ordering remain independent', () => {
 const helper = sources.script.split("const D=JSON.parse")[0];
 const [web,cv] = new Script(helper + '\n[organizedProfileRecords, oldestCVRecords]').runInNewContext();
 const d = fresh();
 const future = {key:'future-fixture',date:'Dec 2099'};
 const collections = [d.seminarSeries,[...d.conferences,future],d.miniWorkshops];
 const w=web(...collections), v=cv(...collections);
 assert.equal(w[0].key,'seminar-series-001');
 assert.equal(w[1].key,future.key);
 assert.equal(v.at(-1).key,future.key);
 assert.notEqual(v[0].key,'seminar-series-001');
 assert.deepEqual(Array.from(w,r=>r.key).sort(),Array.from(v,r=>r.key).sort());
});

test('education activities use stable dated records and survive generation', () => {
 const d=fresh();
 const fixture={key:'fixture-education-activity',date:'Jan 2099',description:'Synthetic education activity'};
 d.educationActivities.push(fixture);
 assert.doesNotThrow(()=>validateData(d));
 for(const html of Object.values(buildPages({...sources,data:d}))) assert.deepEqual(embeddedData(html).educationActivities,d.educationActivities);
 d.educationActivities.push({...fixture});
 assert.throws(()=>validateData(d),/duplicate key/);
});
