/** Data contracts shared by the build and its regression tests. No runtime dependency. */
export const MATH_TOPICS = Object.freeze([
  'Graph Coloring', 'Domination', 'Structural Graph Theory',
  'Competition Graphs', 'Other Combinatorics', 'Game Theory',
]);

const RECORD_COLLECTIONS = ['positions', 'degrees', 'awards', 'editorial', 'service', 'grants', 'seminarSeries', 'conferences', 'miniWorkshops', 'educationActivities'];
const SOURCE_FIELDS = ['sourceUrls', 'verificationNote'];
const ROOT_FIELDS = ['schemaVersion', 'papers', 'education', 'profiles', ...RECORD_COLLECTIONS, 'links', 'textbooks', 'talks', 'shortPublicationIds', 'thesis', 'institutions', 'people', 'studentInstitutionKey', 'enrollments', 'projectMemberships'];
const PAPER_FIELDS = ['key', 'id', 'year', 'month', 'authors', 'title', 'title_ko', 'venue', 'detail', 'tags', 'arxiv', 'arxivPending', 'doi', 'url', 'publishedDate', 'firstSubmitted', ...SOURCE_FIELDS];

export function validateData(data) {
  const errors = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);
  const object = (value, path, allowed) => {
    const valid = value !== null && typeof value === 'object' && !Array.isArray(value);
    if (!valid) fail(path, 'must be a named-field object; positional arrays are not supported');
    else if (allowed) for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) fail(`${path}.${key}`, 'unknown field');
    }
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
  const oneOf = (value, path, choices) => {
    if (!choices.includes(value)) fail(path, `must be one of: ${choices.join(', ')}`);
  };
  const stableKey = (value, path, keys) => {
    if (!string(value, path)) return;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) fail(path, 'must be a stable lowercase key using letters, digits and hyphens');
    if (keys.has(value)) fail(path, `duplicate key ${value}`);
    keys.add(value);
  };
  const provenance = (record, path) => {
    if (record.sourceUrls !== undefined && array(record.sourceUrls, `${path}.sourceUrls`)) record.sourceUrls.forEach((value, i) => url(value, `${path}.sourceUrls[${i}]`));
    if (record.verificationNote !== undefined) string(record.verificationNote, `${path}.verificationNote`);
  };
  // Partial dates represent a range, not an invented exact day. Only certain
  // reversals are rejected when the start and end have different precision.
  const partialDate = (value, path, nullable = false) => {
    if (value === null && nullable) return null;
    if (!string(value, path)) return null;
    const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
    if (!match) { fail(path, 'must be YYYY, YYYY-MM, or YYYY-MM-DD'); return null; }
    const year = Number(match[1]), month = match[2] ? Number(match[2]) : null, day = match[3] ? Number(match[3]) : null;
    if (year < 1000 || month !== null && (month < 1 || month > 12)) { fail(path, 'must be a valid partial ISO date'); return null; }
    const maxDay = month === null ? 31 : new Date(Date.UTC(year, month, 0)).getUTCDate();
    if (day !== null && (day < 1 || day > maxDay)) { fail(path, 'must be a valid calendar date'); return null; }
    return {first: Date.UTC(year, (month ?? 1) - 1, day ?? 1), last: Date.UTC(year, (month ?? 12) - 1, day ?? (month === null ? 31 : maxDay))};
  };
  const dateRange = (record, path, startNullable) => {
    const start = partialDate(record.startDate, `${path}.startDate`, startNullable), end = partialDate(record.endDate, `${path}.endDate`, true);
    if (start && end && start.first > end.last) fail(path, 'endDate is earlier than startDate');
  };
  const reference = (value, path, keys) => {
    if (string(value, path) && !keys.has(value)) fail(path, `unknown reference ${value}`);
  };

  if (!object(data, 'data', ROOT_FIELDS)) throw new Error(errors.join('\n'));
  if (data.schemaVersion !== 2) fail('schemaVersion', 'must be 2; migrate legacy data explicitly before building');
  const ids = new Set(), dois = new Set(), arxivIds = new Set();
  for (const collection of ['papers', 'education']) {
    const keys = new Set();
    if (!array(data[collection], collection)) continue;
    data[collection].forEach((paper, i) => {
      const path = `${collection}[${i}]`;
      if (!object(paper, path, PAPER_FIELDS)) return;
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
      if (typeof paper.doi === 'string' && paper.doi) {
        const canonical = paper.doi.trim().toLowerCase();
        if (dois.has(canonical)) fail(`${path}.doi`, 'duplicate DOI; update the existing publication instead of adding a copy');
        dois.add(canonical);
      }
      if (typeof paper.arxiv === 'string' && paper.arxiv) {
        const canonical = paper.arxiv.trim().toLowerCase().replace(/v\d+$/, '');
        if (arxivIds.has(canonical)) fail(`${path}.arxiv`, 'duplicate arXiv ID; versions belong to the same publication');
        arxivIds.add(canonical);
      }
      if (paper.url !== undefined) url(paper.url, `${path}.url`);
      if (paper.publishedDate !== undefined) date(paper.publishedDate, `${path}.publishedDate`);
      if (paper.firstSubmitted !== undefined) date(paper.firstSubmitted, `${path}.firstSubmitted`, true);
      if (paper.arxivPending !== undefined && typeof paper.arxivPending !== 'boolean') fail(`${path}.arxivPending`, 'must be a boolean');
      if (paper.arxivPending && paper.arxiv) fail(path, 'an announced arXiv ID and arxivPending cannot both be set');
      if (paper.id === null && paper.arxiv && paper.venue === 'Manuscript') fail(`${path}.venue`, 'an announced arXiv preprint must not retain the Manuscript label; update venue to arXiv preprint');
      if (paper.venue === 'arXiv preprint' && !paper.arxiv && !paper.arxivPending) fail(path, 'an arXiv preprint needs an arXiv ID or explicit announcement-pending status');
      provenance(paper, path);
      if (collection === 'papers' || paper.key !== undefined) stableKey(paper.key, `${path}.key`, keys);
      if (collection === 'papers') {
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
  for (const collection of RECORD_COLLECTIONS) {
    const keys = new Set();
    if (!array(data[collection], collection)) continue;
    data[collection].forEach((record, i) => {
      const path = `${collection}[${i}]`;
      if (!object(record, path, ['key', 'date', 'description', 'url', 'details', ...SOURCE_FIELDS])) return;
      stableKey(record.key, `${path}.key`, keys);
      string(record.date, `${path}.date`);
      string(record.description, `${path}.description`);
      if (record.url !== undefined) url(record.url, `${path}.url`);
      provenance(record, path);
      if (record.details !== undefined && array(record.details, `${path}.details`)) {
        const detailKeys = new Set();
        record.details.forEach((detail, j) => {
          const detailPath = `${path}.details[${j}]`;
          if (!object(detail, detailPath, ['key', 'date', 'description', ...SOURCE_FIELDS])) return;
          stableKey(detail.key, `${detailPath}.key`, detailKeys);
          string(detail.date, `${detailPath}.date`);
          string(detail.description, `${detailPath}.description`);
          provenance(detail, detailPath);
        });
      }
    });
  }
  for (const collection of ['links', 'textbooks']) {
    const keys = new Set();
    if (!array(data[collection], collection)) continue;
    data[collection].forEach((link, i) => {
      const path = `${collection}[${i}]`;
      if (!object(link, path, ['key', 'label', 'url'])) return;
      stableKey(link.key, `${path}.key`, keys);
      string(link.label, `${path}.label`);
      url(link.url, `${path}.url`);
    });
  }
  if (array(data.talks, 'talks')) {
    const keys = new Set();
    data.talks.forEach((talk, i) => {
      const path = `talks[${i}]`;
      if (!object(talk, path, ['key', 'date', 'event', 'title', 'role', ...SOURCE_FIELDS])) return;
      stableKey(talk.key, `${path}.key`, keys);
      for (const field of ['date', 'event', 'title']) string(talk[field], `${path}.${field}`);
      oneOf(talk.role, `${path}.role`, ['speaker', 'invited', 'plenary', 'designated-discussant']);
      provenance(talk, path);
    });
  }
  const institutions = new Set(), people = new Set();
  if (array(data.institutions, 'institutions')) data.institutions.forEach((institution, i) => {
    const path = `institutions[${i}]`;
    if (!object(institution, path, ['key', 'name'])) return;
    stableKey(institution.key, `${path}.key`, institutions);
    string(institution.name, `${path}.name`);
  });
  if (array(data.people, 'people')) data.people.forEach((person, i) => {
    const path = `people[${i}]`;
    if (!object(person, path, ['key', 'name', 'aliases'])) return;
    stableKey(person.key, `${path}.key`, people);
    string(person.name, `${path}.name`);
    if (person.aliases !== undefined && array(person.aliases, `${path}.aliases`)) {
      person.aliases.forEach((alias, j) => string(alias, `${path}.aliases[${j}]`));
      if (new Set(person.aliases).size !== person.aliases.length) fail(`${path}.aliases`, 'contains duplicate aliases');
    }
  });
  reference(data.studentInstitutionKey, 'studentInstitutionKey', institutions);
  if (array(data.enrollments, 'enrollments')) {
    const keys = new Set(), current = new Set();
    data.enrollments.forEach((enrollment, i) => {
      const path = `enrollments[${i}]`;
      if (!object(enrollment, path, ['key', 'personKey', 'institutionKey', 'degree', 'status', 'startDate', 'endDate', 'thesisTitle', 'thesisUrl', 'note', ...SOURCE_FIELDS])) return;
      stableKey(enrollment.key, `${path}.key`, keys);
      reference(enrollment.personKey, `${path}.personKey`, people);
      reference(enrollment.institutionKey, `${path}.institutionKey`, institutions);
      oneOf(enrollment.degree, `${path}.degree`, ['masters', 'doctoral']);
      oneOf(enrollment.status, `${path}.status`, ['current', 'graduated', 'inactive']);
      dateRange(enrollment, path, true);
      if (enrollment.thesisTitle !== null) string(enrollment.thesisTitle, `${path}.thesisTitle`);
      if (enrollment.thesisUrl !== undefined) url(enrollment.thesisUrl, `${path}.thesisUrl`);
      if (enrollment.note !== undefined) string(enrollment.note, `${path}.note`);
      provenance(enrollment, path);
      if (enrollment.status === 'current') {
        if (enrollment.endDate !== null) fail(`${path}.endDate`, 'must be null for a current student');
        if (enrollment.thesisTitle !== null) fail(`${path}.thesisTitle`, 'must be null for a current student');
        if (enrollment.institutionKey !== data.studentInstitutionKey) fail(`${path}.institutionKey`, 'current student must belong to studentInstitutionKey');
        const identity = JSON.stringify([enrollment.personKey, enrollment.institutionKey, enrollment.degree]);
        if (current.has(identity)) fail(path, 'duplicate current enrollment for the same person, institution and degree');
        current.add(identity);
      }
      if (enrollment.status === 'graduated' && enrollment.endDate === null) fail(`${path}.endDate`, 'is required for a graduated student');
    });
  }
  if (array(data.projectMemberships, 'projectMemberships')) {
    const keys = new Set();
    data.projectMemberships.forEach((membership, i) => {
      const path = `projectMemberships[${i}]`;
      if (!object(membership, path, ['key', 'personKey', 'institutionKey', 'status', 'startDate', 'endDate', 'note', ...SOURCE_FIELDS])) return;
      stableKey(membership.key, `${path}.key`, keys);
      reference(membership.personKey, `${path}.personKey`, people);
      reference(membership.institutionKey, `${path}.institutionKey`, institutions);
      oneOf(membership.status, `${path}.status`, ['active', 'past']);
      dateRange(membership, path, false);
      if (membership.note !== undefined) string(membership.note, `${path}.note`);
      provenance(membership, path);
      if (membership.status === 'active') {
        if (membership.endDate !== null) fail(`${path}.endDate`, 'must be null for an active project membership');
        if (membership.institutionKey !== data.studentInstitutionKey) fail(`${path}.institutionKey`, 'active project member must belong to studentInstitutionKey');
      }
      if (membership.status === 'past' && membership.endDate === null) fail(`${path}.endDate`, 'is required for a past project membership');
    });
  }
  string(data.thesis, 'thesis');
  if (errors.length) throw new Error(`Site data validation failed:\n${errors.map(e => `- ${e}`).join('\n')}`);
  return data;
}
