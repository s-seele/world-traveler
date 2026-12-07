// Loose dates: a trip or pin date can be precise to the day, the month or
// only the year. They are stored as partial ISO strings ("2026",
// "2026-05", "2026-05-12"), which sort correctly as plain strings.

const MONTHS = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
];

// Accepted spellings of month names: the first three letters, plus "mrz"
// and "mar" for März.
const MONTH_PREFIXES = ['jan', 'feb', 'mär', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'];

function monthFromName(name) {
  const key = name.toLowerCase().replace(/\.$/, '');
  if (key.length < 3) return null;
  if (key === 'mrz' || key.startsWith('mar')) return 3;
  const index = MONTH_PREFIXES.findIndex((prefix) => key.startsWith(prefix));
  return index < 0 ? null : index + 1;
}

const pad = (n) => String(n).padStart(2, '0');

function isValidDay(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

// Parses what people type: "12.5.2026", "5.2026", "Mai 2026", "12. Mai 2026"
// or "2026". Returns the partial ISO string, '' for empty input, or null
// when the input isn't a date.
export function parseLooseDate(input) {
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text) return '';

  let match = text.match(/^(\d{4})$/);
  if (match) return match[1];

  match = text.match(/^(\d{1,2})\.(\d{4})$/);
  if (match) {
    const month = Number(match[1]);
    return month >= 1 && month <= 12 ? `${match[2]}-${pad(month)}` : null;
  }

  match = text.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (match) {
    const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    return isValidDay(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null;
  }

  match = text.match(/^(?:(\d{1,2})\.? )?([A-Za-zÄÖÜäöü]+\.?) (\d{4})$/);
  if (match) {
    const month = monthFromName(match[2]);
    if (!month) return null;
    const year = Number(match[3]);
    if (!match[1]) return `${year}-${pad(month)}`;
    const day = Number(match[1]);
    return isValidDay(year, month, day) ? `${year}-${pad(month)}-${pad(day)}` : null;
  }

  return null;
}

// "2026-05-12" → "12. Mai 2026", "2026-05" → "Mai 2026", "2026" → "2026".
export function formatLooseDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  if (!month) return String(year);
  if (!day) return `${MONTHS[month - 1]} ${year}`;
  return `${day}. ${MONTHS[month - 1]} ${year}`;
}

// The form fields show dates the way they are typed: "12.5.2026", "Mai 2026".
export function editableLooseDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-').map(Number);
  if (!month) return String(year);
  if (!day) return `${MONTHS[month - 1]} ${year}`;
  return `${day}.${month}.${year}`;
}

export function formatDateRange(start, end) {
  if (!end || end === start) return formatLooseDate(start);
  return `${formatLooseDate(start)} – ${formatLooseDate(end)}`;
}

export const yearOf = (value) => Number(value.slice(0, 4));

// First and last day a loose date can mean, for comparing ranges.
export const earliestDay = (value) => (value + '-01-01').slice(0, 10);
export function latestDay(value) {
  const [year, month, day] = value.split('-').map(Number);
  if (day) return value;
  if (month) return `${year}-${pad(month)}-${pad(new Date(Date.UTC(year, month, 0)).getUTCDate())}`;
  return `${year}-12-31`;
}
