import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validateData } from './validate-data.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const recordCollections = [
  'positions', 'degrees', 'awards', 'editorial', 'service', 'grants',
  'seminarSeries', 'conferences', 'miniWorkshops',
];
const keyFor = (prefix, index) => prefix.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase()) + '-' + String(index + 1).padStart(3, '0');

function namedRecord(row, key, nested = false) {
  if (!Array.isArray(row) || row.length < 2 || row.length > (nested ? 2 : 4)) {
    throw new Error('Unexpected legacy record: ' + key);
  }
  const record = { key, date: row[0], description: row[1] };
  if (row[2]) record.url = row[2];
  if (row[3]) record.details = row[3].map((child, index) => namedRecord(child, keyFor(key + '-detail', index), true));
  return record;
}

function knownCurrentStart(label) {
  const match = /^([A-Z][a-z]{2}) (\d{4}) – present$/.exec(label);
  if (!match || !MONTHS.includes(match[1])) throw new Error('Unrecognized legacy student period: ' + label);
  return match[2] + '-' + String(MONTHS.indexOf(match[1]) + 1).padStart(2, '0');
}

/**
 * One-time, lossless migration of the former schema. Production builds accept
 * only schema 2. This utility also adapts the immutable visual-test baseline.
 * Existing keys must never be regenerated during ordinary content maintenance.
 */
export function migrateLegacyData(input) {
  if (input.schemaVersion !== undefined) throw new Error('Expected legacy data without schemaVersion; do not remigrate current records.');
  const source = structuredClone(input);
  const data = { schemaVersion: 2, ...source };
  for (const collection of recordCollections) {
    data[collection] = source[collection].map((row, index) => namedRecord(row, keyFor(collection, index)));
  }
  for (const collection of ['links', 'textbooks']) {
    data[collection] = source[collection].map(([label, url], index) => ({ key: keyFor(collection, index), label, url }));
  }
  const roles = { invited: 'invited', plenary: 'plenary', 'designated discussant': 'designated-discussant' };
  data.talks = source.talks.map(([date, originalEvent, title], index) => {
    const match = / \((invited|plenary|designated discussant)\)$/.exec(originalEvent);
    return {
      key: keyFor('talk', index), date,
      event: match ? originalEvent.slice(0, match.index) : originalEvent,
      title, role: match ? roles[match[1]] : 'speaker',
    };
  });

  data.institutions = [
    { key: 'snu', name: 'Seoul National University' },
    { key: 'ajou', name: 'Ajou University' },
  ];
  data.studentInstitutionKey = 'snu';
  data.people = [];
  const peopleByName = new Map();
  function personKey(name) {
    if (peopleByName.has(name)) return peopleByName.get(name);
    const key = keyFor('person', data.people.length);
    const aliases = /^(.*?) \((.*?)\)$/.exec(name);
    const person = { key, name };
    if (aliases) person.aliases = [aliases[1], aliases[2]];
    data.people.push(person);
    peopleByName.set(name, key);
    return key;
  }

  data.enrollments = [];
  for (const degree of ['masters', 'doctoral']) {
    for (const [name, period, note] of source.students[degree]) {
      const record = {
        key: keyFor('enrollment', data.enrollments.length),
        personKey: personKey(name), institutionKey: 'snu', degree,
        status: 'current', startDate: knownCurrentStart(period), endDate: null,
        thesisTitle: null,
      };
      if (note) record.note = note;
      data.enrollments.push(record);
    }
  }
  data.projectMemberships = source.students['project-members'].map(([name, period, note], index) => {
    const record = {
      key: keyFor('project-membership', index), personKey: personKey(name),
      institutionKey: 'snu', status: 'active',
      startDate: knownCurrentStart(period), endDate: null,
    };
    if (note) record.note = note;
    return record;
  });
  for (const [name, degreeAndYear, thesisTitle] of source.alumni) {
    const match = /^(Ph\.D\.|M\.S\.), (\d{4})$/.exec(degreeAndYear);
    if (!match) throw new Error('Unrecognized legacy graduation: ' + degreeAndYear);
    data.enrollments.push({
      key: keyFor('enrollment', data.enrollments.length),
      personKey: personKey(name), institutionKey: 'ajou',
      degree: match[1] === 'Ph.D.' ? 'doctoral' : 'masters', status: 'graduated',
      startDate: null, endDate: match[2], thesisTitle,
    });
  }
  delete data.students;
  delete data.alumni;
  return data;
}

async function main() {
  const [input, output, ...extra] = process.argv.slice(2);
  if (!input || !output || extra.length) throw new Error('Usage: node scripts/migrate-legacy-data.mjs INPUT OUTPUT');
  const migrated = migrateLegacyData(JSON.parse(await readFile(input, 'utf8')));
  validateData(migrated);
  await writeFile(output, JSON.stringify(migrated, null, 2) + '\n');
  console.log('Migrated legacy data to schema 2 without changing recorded facts.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
