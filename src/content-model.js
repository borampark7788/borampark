'use strict';

// Shared presentation helpers. Dates retain their recorded precision: a year
// alone never turns into an invented January date in a student's visible record.
const CONTENT_MONTHS = Object.freeze([
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]);

function formatPartialDate(value) {
  if (value === null || value === undefined || value === '') return '';
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(value);
  if (!match) throw new Error('Unrecognized partial date: ' + value);
  const [, year, month, day] = match;
  if (!month) return year;
  const monthName = CONTENT_MONTHS[Number(month) - 1];
  if (!monthName) throw new Error('Invalid month: ' + value);
  if (!day) return monthName + ' ' + year;
  return monthName + ' ' + Number(day) + ', ' + year;
}

function formatPeriod(startDate, endDate) {
  const start = formatPartialDate(startDate);
  const end = formatPartialDate(endDate);
  if (!start) return end;
  return start + ' – ' + (end || 'present');
}

function degreeLabel(degree) {
  const labels = { masters: 'M.S.', doctoral: 'Ph.D.' };
  if (!Object.hasOwn(labels, degree)) throw new Error('Unknown degree: ' + degree);
  return labels[degree];
}

function presentationEvent(record) {
  const suffixes = {
    speaker: '',
    invited: ' (invited)',
    plenary: ' (plenary)',
    'designated-discussant': ' (designated discussant)',
  };
  if (!Object.hasOwn(suffixes, record.role)) {
    throw new Error('Unknown presentation role: ' + record.role);
  }
  return record.event + suffixes[record.role];
}

// Preserve the established CV ordering: first recorded year/month, then source
// order within the same month. This helper does not assert an unknown exact day.
function recordDateKey(label) {
  const year = Number(label.match(/(?:19|20)\d{2}/)?.[0] || 9999);
  const numericMonth = label.match(/(?:19|20)\d{2}[.-](\d{1,2})/)?.[1];
  const namedMonth = label.match(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i)?.[0];
  const month = numericMonth ? Number(numericMonth)
    : namedMonth ? CONTENT_MONTHS.findIndex(value => value.toLowerCase() === namedMonth.toLowerCase()) + 1
    : 1;
  return year * 12 + month;
}

// Sort by the recorded start date, not the end of a range. Unknown month/day
// sorts after known dates within that year/month; no visible date is invented.
function profileDateKey(label) {
  const year = /(?:19|20)\d{2}/.exec(label);
  if (!year) return 0;
  const prefix = label.slice(0, year.index);
  const suffix = label.slice(year.index + 4);
  const named = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b(?:\s+(\d{1,2}))?/i.exec(prefix);
  const numeric = /^[.-](\d{1,2})(?:[.-](\d{1,2}))?/.exec(suffix);
  const month = named ? CONTENT_MONTHS.findIndex(m => m.toLowerCase() === named[1].toLowerCase()) + 1 : numeric ? Number(numeric[1]) : 0;
  const day = named ? Number(named[2] || 0) : numeric ? Number(numeric[2] || 0) : 0;
  return Number(year[0]) * 10000 + month * 100 + day;
}

function newestProfileRecords(...collections) {
  return collections.flat().sort((a, b) => profileDateKey(b.date) - profileDateKey(a.date));
}

// Website and CV deliberately have opposite chronological orders.
function oldestCVRecords(...collections) {
  return collections.flat().sort((a,b) => profileDateKey(a.date) - profileDateKey(b.date));
}
function organizedProfileRecords(...collections) {
  const sorted = newestProfileRecords(...collections);
  const pinnedKey = 'seminar-series-001';
  return [...sorted.filter(r => r.key === pinnedKey), ...sorted.filter(r => r.key !== pinnedKey)];
}
