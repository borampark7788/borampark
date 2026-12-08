/** Data contracts shared by the build and its regression tests. No runtime dependency. */
export const MATH_TOPICS = Object.freeze([
  'Graph Coloring', 'Domination', 'Structural Graph Theory',
  'Competition Graphs', 'Other Combinatorics', 'Game Theory',
]);

export function validateData(data) {
  const errors = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);
  const object = (value, path) => {
    const valid = value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!valid) fail(path, 'must be an object');
    return valid;
  };
  const array = (value, path) => {
    const valid = Array.isArray(value);
    if (!valid) fail(path, 'must be an array');
    return valid;
  };
  const string = (value, path, allowEmpty = false) => {
    const valid = typeof value === 'string' && (allowEmpty || value.trim().length > 0);
    if (!valid) fail(path, allowEmpty ? 'must be a string' : 'must be a nonempty string');
    return valid;
  };
  const url = (value, path) => {
    if (!string(value, path)) return;
    try {
      const parsed = new URL(value);
      if (!['http:', 'https:'].includes(parsed.protocol)) fail(path, 'must use http or https');
    } catch { fail(path, 'must be an absolute URL'); }
  };
  const date = (value, path, timestamp = false) => {
    if (!string(value, path)) return;
    const format = timestamp ? /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/ : /^\d{4}-\d{2}-\d{2}$/;
    const parsed = new Date(value);
    if (!format.test(value) || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value.slice(0, 10)) {
      fail(path, timestamp ? 'must be a valid original UTC timestamp (YYYY-MM-DDTHH:mm:ssZ)' : 'must be a valid date (YYYY-MM-DD)');
    }
  };
  const pair = (row, path, extra = false) => {
    if (!array(row, path)) return;
    if (row.length < 2 || row.length > (extra ? 3 : 2)) fail(path, `must have ${extra ? 'two or three' : 'two'} entries`);
    string(row[0], `${path}[0]`);
    string(row[1], `${path}[1]`);
    if (extra && row[2] !== undefined) string(row[2], `${path}[2]`, true);
  };
  const record = (row, path) => {
    if (!array(row, path)) return;
    if (row.length < 2 || row.length > 4) fail(path, 'must be [date, description, optional URL, optional subrecords]');
    string(row[0], `${path}[0]`);
    string(row[1], `${path}[1]`);
    if (row[2] !== undefined && row[2] !== null) url(row[2], `${path}[2]`);
    if (row[3] !== undefined && array(row[3], `${path}[3]`)) row[3].forEach((v, i) => pair(v, `${path}[3][${i}]`));
  };

  if (!object(data, 'data')) throw new Error(errors.join('\n'));
  const ids = new Set(), keys = new Set();
  for (const collection of ['papers', 'education']) {
    if (!array(data[collection], collection)) continue;
    data[collection].forEach((paper, i) => {
      const path = `${collection}[${i}]`;
      if (!object(paper, path)) return;
      if (!Object.hasOwn(paper, 'id') || !(paper.id === null || (Number.isInteger(paper.id) && paper.id > 0))) fail(`${path}.id`, 'must be a positive integer for published/accepted papers, or explicit null');
      if (!Number.isInteger(paper.year) || paper.year < 1000 || paper.year > 9999) fail(`${path}.year`, 'must be a four-digit integer');
      if (!Number.isInteger(paper.month) || paper.month < 0 || paper.month > 12) fail(`${path}.month`, 'must be an integer from 0 (unknown) to 12');
      for (const field of ['title', 'venue']) string(paper[field], `${path}.${field}`);
      string(paper.detail, `${path}.detail`, true);
      if (array(paper.authors, `${path}.authors`)) {
        if (!paper.authors.length) fail(`${path}.authors`, 'must contain at least one author');
        paper.authors.forEach((v, j) => string(v, `${path}.authors[${j}]`));
        if (new Set(paper.authors).size !== paper.authors.length) fail(`${path}.authors`, 'contains duplicate authors');
      }
      if (array(paper.tags, `${path}.tags`)) {
        if (!paper.tags.length) fail(`${path}.tags`, 'must contain at least one existing research topic');
        const allowed = collection === 'papers' ? MATH_TOPICS : ['Mathematics Education'];
        paper.tags.forEach((v, j) => { if (!allowed.includes(v)) fail(`${path}.tags[${j}]`, 'is not an existing research topic'); });
        if (new Set(paper.tags).size !== paper.tags.length) fail(`${path}.tags`, 'contains duplicate topics');
      }
      for (const field of ['arxiv', 'doi', 'title_ko']) if (paper[field] !== undefined) string(paper[field], `${path}.${field}`, true);
      if (paper.arxiv && !/^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/.test(paper.arxiv)) fail(`${path}.arxiv`, 'must be an arXiv ID rather than a URL');
      if (paper.doi && !/^10\.\d{4,9}\//.test(paper.doi)) fail(`${path}.doi`, 'must be a DOI rather than a URL');
      if (paper.url !== undefined) url(paper.url, `${path}.url`);
      if (paper.publishedDate !== undefined) date(paper.publishedDate, `${path}.publishedDate`);
      if (paper.firstSubmitted !== undefined) date(paper.firstSubmitted, `${path}.firstSubmitted`, true);
      if (paper.arxivPending !== undefined && typeof paper.arxivPending !== 'boolean') fail(`${path}.arxivPending`, 'must be a boolean');
      if (paper.arxivPending && paper.arxiv) fail(path, 'an announced arXiv ID and arxivPending cannot both be set');
      if (paper.id === null && paper.arxiv && paper.venue === 'Manuscript') fail(`${path}.venue`, 'an announced arXiv preprint must not retain the Manuscript label; update venue to arXiv preprint');
      if (paper.venue === 'arXiv preprint' && !paper.arxiv && !paper.arxivPending) fail(path, 'an arXiv preprint needs an arXiv ID or explicit announcement-pending status');
      if (collection === 'papers') {
        if (string(paper.key, `${path}.key`) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(paper.key)) fail(`${path}.key`, 'must be a stable lowercase permalink key using letters, digits and hyphens');
        if (keys.has(paper.key)) fail(`${path}.key`, `duplicate key ${paper.key}`);
        keys.add(paper.key);
        if (paper.id !== null && paper.id !== undefined) {
          if (ids.has(paper.id)) fail(`${path}.id`, `duplicate publication number ${paper.id}`);
          ids.add(paper.id);
        }
      }
    });
  }
  if (array(data.shortPublicationIds, 'shortPublicationIds')) {
    const selected = new Set();
    data.shortPublicationIds.forEach((id, i) => {
      if (!Number.isInteger(id) || !ids.has(id)) fail(`shortPublicationIds[${i}]`, 'must reference an existing published/accepted mathematics paper');
      if (selected.has(id)) fail(`shortPublicationIds[${i}]`, `duplicate selection ${id}`);
      selected.add(id);
    });
  }
  if (object(data.profiles, 'profiles')) for (const [name, address] of Object.entries(data.profiles)) {
    string(name, 'profiles author name'); url(address, `profiles[${JSON.stringify(name)}]`);
  }
  for (const collection of ['positions', 'degrees', 'awards', 'editorial', 'service', 'grants', 'seminarSeries', 'conferences', 'miniWorkshops']) {
    if (array(data[collection], collection)) data[collection].forEach((row, i) => record(row, `${collection}[${i}]`));
  }
  for (const collection of ['links', 'textbooks']) if (array(data[collection], collection)) data[collection].forEach((row, i) => {
    pair(row, `${collection}[${i}]`);
    if (Array.isArray(row)) url(row[1], `${collection}[${i}][1]`);
  });
  for (const collection of ['alumni', 'talks']) if (array(data[collection], collection)) data[collection].forEach((row, i) => {
    if (!array(row, `${collection}[${i}]`)) return;
    if (row.length !== 3) fail(`${collection}[${i}]`, 'must have three entries');
    row.forEach((v, j) => string(v, `${collection}[${i}][${j}]`));
  });
  if (object(data.students, 'students')) {
    const groups = ['masters', 'doctoral', 'project-members'];
    for (const group of groups) if (array(data.students[group], `students.${group}`)) data.students[group].forEach((row, i) => pair(row, `students.${group}[${i}]`, true));
    for (const group of Object.keys(data.students)) if (!groups.includes(group)) fail(`students.${group}`, 'has no matching existing page section');
  }
  string(data.thesis, 'thesis');
  if (errors.length) throw new Error(`Site data validation failed:\n${errors.map(e => `- ${e}`).join('\n')}`);
  return data;
}
