// Habit history import: read a CSV of daily values, preview it, then add it to the habit log.
// Nothing you logged yourself is overwritten, a second import never doubles a day, and an import
// can be undone without touching values you have edited or logged since.
import { validDate, type Habit, type Mark, type Workspace } from './model.ts';

export type CellKind = 'value' | 'zero' | 'missing' | 'invalid' | 'ambiguous' | 'unusual';
export type Cell = {
  day: string;
  raw: string;
  kind: CellKind;
  amount?: number; // the value in the stored unit
  clock?: number; // for ambiguous hours such as 3.45: the "3 h 45 min" reading, in minutes
};
export type HistoryColumn = {
  index: number;
  header: string;
  name: string;
  unit: string; // stored unit: minutes for any time column
  hours: boolean; // the file is in hours; values are stored as minutes
  cells: Cell[];
  counts: Record<CellKind, number>;
  suggested: number; // a target from the most recent four weeks of values
  icon: Habit['icon'];
  match: string; // an existing habit with the same name, if any
};
export type History = {
  rows: number;
  first: string;
  last: string;
  columns: HistoryColumn[];
  problems: string[];
};
export type ColumnChoice = {
  into: 'new' | 'skip' | string; // a new habit, skip the column, or an existing habit id
  name: string;
  target: number;
  ambiguous: 'hold' | 'decimal' | 'clock';
  unusual: boolean; // also import values far outside the usual range
};
export type ImportPlan = {
  habits: Habit[];
  entries: Array<{ day: string; habit: string; mark: Mark }>;
  kept: number; // days that already had a value, left as they were
  held: number; // ambiguous, unusual or unreadable values left out
  byHabit: Record<string, number>;
};

const MISSING = /^(|unknown|n\/?a|-|\?|null)$/i;
const ZERO = /^(no|none)$/i;
const NUMBER = /^\d+(\.\d+)?$/;
const HOURS = /^(h|hr|hrs|hour|hours)$/i;
const MINUTES = /^(m|min|mins|minute|minutes)$/i;

// RFC 4180 style: quoted fields, doubled quotes, commas and line breaks inside quotes.
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim()));
}

const median = (values: number[]) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
// A rounded target: 5s under 60, 10s under 300, 50s under 1000, then 100s.
export function niceTarget(value: number) {
  if (value <= 0) return 1;
  const step = value < 60 ? 5 : value < 300 ? 10 : value < 1000 ? 50 : 100;
  return Math.max(1, Math.round(value / step) * step);
}
function iconFor(name: string): Habit['icon'] {
  if (/walk|exercise|run|gym|yoga|sport|workout|steps/i.test(name)) return 'Walk';
  if (/read|study|work|book|learn|code|class/i.test(name)) return 'Read';
  if (/naam|jaap|jap|medit|breath|pray|mind|calm/i.test(name)) return 'Breathe';
  return 'Habit';
}
const plainName = (name: string) =>
  name
    .replace(/\(.*?\)/g, '')
    .trim()
    .toLowerCase();

export function readHistory(text: string, db: Pick<Workspace, 'habits'>, today: string): History {
  const table = parseCsv(text);
  const problems: string[] = [];
  if (table.length < 2) throw new Error('The file needs a header row and at least one day.');
  const header = table[0].map((cell) => cell.trim());
  if (!/date|day/i.test(header[0] ?? ''))
    throw new Error('The first column must be the date, for example "Date".');
  if (header.length < 2) throw new Error('Add at least one habit column after the date.');
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const [index, row] of table.slice(1).entries()) {
    const day = (row[0] ?? '').trim();
    const line = index + 2;
    if (!validDate(day)) problems.push(`Line ${line}: "${day}" is not a YYYY-MM-DD date; skipped.`);
    else if (day > today) problems.push(`Line ${line}: ${day} is in the future; skipped.`);
    else if (seen.has(day))
      problems.push(`Line ${line}: ${day} appears twice; the first row is used.`);
    else {
      seen.add(day);
      rows.push(row);
    }
  }
  if (!rows.length) throw new Error('No usable dates were found.');
  rows.sort((a, b) => a[0].trim().localeCompare(b[0].trim()));
  const columns = header.slice(1).map((title, offset): HistoryColumn => {
    const index = offset + 1;
    const unitMatch = title.match(/\(([^)]+)\)\s*$/);
    const sourceUnit = unitMatch?.[1].trim() ?? '';
    const hours = HOURS.test(sourceUnit);
    const minutes = MINUTES.test(sourceUnit);
    const name = title.replace(/\s*\([^)]*\)\s*$/, '').trim() || `Column ${index + 1}`;
    const unit = hours || minutes ? 'min' : sourceUnit.toLowerCase().slice(0, 30) || 'times';
    const cells: Cell[] = rows.map((row) => {
      const day = row[0].trim();
      const raw = (row[index] ?? '').trim();
      if (MISSING.test(raw)) return { day, raw, kind: 'missing' };
      if (ZERO.test(raw)) return { day, raw, kind: 'zero', amount: 0 };
      if (!NUMBER.test(raw)) return { day, raw, kind: 'invalid' };
      const value = Number(raw);
      if (!hours) return { day, raw, kind: 'value', amount: Math.round(value) };
      if (value > 24) return { day, raw, kind: 'invalid' };
      const [whole, fraction = ''] = raw.split('.');
      const decimal = Math.round(value * 60);
      // 3.45 could be 3.45 hours (3 h 27 min) or 3 h 45 min; ask instead of guessing.
      if (fraction.length === 2 && Number(fraction) < 60)
        return {
          day,
          raw,
          kind: 'ambiguous',
          amount: decimal,
          clock: Number(whole) * 60 + Number(fraction),
        };
      return { day, raw, kind: 'value', amount: decimal };
    });
    const usual = median(
      cells.filter((cell) => cell.kind === 'value' && cell.amount! > 0).map((c) => c.amount!),
    );
    for (const cell of cells)
      if (cell.kind === 'value' && usual > 0 && cell.amount! > usual * 5) cell.kind = 'unusual';
    const counts: Record<CellKind, number> = {
      value: 0,
      zero: 0,
      missing: 0,
      invalid: 0,
      ambiguous: 0,
      unusual: 0,
    };
    for (const cell of cells) counts[cell.kind]++;
    const recent = cells
      .slice(-28)
      .filter((cell) => cell.kind === 'value' && cell.amount! > 0)
      .map((cell) => cell.amount!);
    const sameName = (h: Habit) => plainName(h.name) === plainName(name);
    const sameUnit = (h: Habit) =>
      hours || minutes ? MINUTES.test(h.unit) : h.unit.trim().toLowerCase() === unit;
    const match = db.habits.find((h) => sameName(h) && sameUnit(h))?.id ?? '';
    return {
      index,
      header: title,
      name,
      unit,
      hours,
      cells,
      counts,
      suggested: niceTarget(median(recent.length ? recent : [usual])),
      icon: iconFor(name),
      match,
    };
  });
  return {
    rows: rows.length,
    first: rows[0][0].trim(),
    last: rows[rows.length - 1][0].trim(),
    columns,
    problems,
  };
}

export const defaultChoice = (column: HistoryColumn): ColumnChoice => ({
  into: column.match || 'new',
  name: column.name,
  target: column.suggested,
  ambiguous: 'hold',
  unusual: false,
});

// Habits a column may go into: minute-based habits for time columns, the same unit otherwise.
export const fitsColumn = (column: HistoryColumn, habit: Habit) =>
  column.unit === 'min'
    ? MINUTES.test(habit.unit)
    : habit.unit.trim().toLowerCase() === column.unit;

export function planImport(
  db: Pick<Workspace, 'habits' | 'log'>,
  history: History,
  choices: ColumnChoice[],
  id: string,
): ImportPlan {
  const habits: Habit[] = [];
  const entries: ImportPlan['entries'] = [];
  const byHabit: Record<string, number> = {};
  let kept = 0;
  let held = 0;
  history.columns.forEach((column, i) => {
    const choice = choices[i];
    if (!choice || choice.into === 'skip') return;
    let habit = db.habits.find((h) => h.id === choice.into && fitsColumn(column, h));
    if (!habit) {
      if (choice.into !== 'new') return;
      const target = Math.max(1, Math.round(choice.target) || column.suggested);
      habit = {
        id: `${id}-${column.index}`,
        name: choice.name.trim().slice(0, 80) || column.name,
        unit: column.unit,
        target,
        minimum: 0,
        minutes: 0,
        icon: column.icon,
        src: id,
      };
      habits.push(habit);
    }
    for (const cell of column.cells) {
      if (cell.kind === 'missing') continue;
      let amount = cell.amount;
      if (cell.kind === 'invalid') amount = undefined;
      if (cell.kind === 'unusual' && !choice.unusual) amount = undefined;
      if (cell.kind === 'ambiguous')
        amount =
          choice.ambiguous === 'decimal'
            ? cell.amount
            : choice.ambiguous === 'clock'
              ? cell.clock
              : undefined;
      if (amount === undefined) {
        held++;
        continue;
      }
      if (db.log[cell.day]?.[habit.id]) {
        kept++;
        continue;
      }
      entries.push({
        day: cell.day,
        habit: habit.id,
        mark: {
          amount: Math.min(9999999, Math.max(0, Math.round(amount))),
          usual: habit.target,
          minimum: habit.minimum,
          unit: habit.unit,
          src: id,
        },
      });
      byHabit[habit.id] = (byHabit[habit.id] ?? 0) + 1;
    }
  });
  return { habits, entries, kept, held, byHabit };
}

export function applyImport(db: Workspace, plan: ImportPlan): Workspace {
  const log = { ...db.log };
  for (const { day, habit, mark } of plan.entries) {
    if (log[day]?.[habit]) continue;
    log[day] = { ...log[day], [habit]: mark };
  }
  const known = new Set(db.habits.map((h) => h.id));
  return { ...db, habits: [...db.habits, ...plan.habits.filter((h) => !known.has(h.id))], log };
}

export const newImportId = () => `import-${Date.now().toString(36)}`;
const importTime = (id: string) => {
  const stamp = parseInt(id.replace(/^import-/, '').split('-')[0], 36);
  return Number.isFinite(stamp) ? stamp : 0;
};

// Previous imports, newest first, with what remains of each.
export function importsIn(db: Pick<Workspace, 'habits' | 'log'>) {
  const found = new Map<
    string,
    { id: string; values: number; from: string; to: string; habits: Set<string> }
  >();
  for (const [day, marks] of Object.entries(db.log))
    for (const [habit, mark] of Object.entries(marks)) {
      if (!mark.src) continue;
      const entry = found.get(mark.src) ?? {
        id: mark.src,
        values: 0,
        from: day,
        to: day,
        habits: new Set(),
      };
      entry.values++;
      if (day < entry.from) entry.from = day;
      if (day > entry.to) entry.to = day;
      entry.habits.add(habit);
      found.set(mark.src, entry);
    }
  for (const h of db.habits)
    if (h.src && !found.has(h.src))
      found.set(h.src, { id: h.src, values: 0, from: '', to: '', habits: new Set([h.id]) });
  return [...found.values()]
    .map((entry) => ({ ...entry, habits: entry.habits.size, at: importTime(entry.id) }))
    .sort((a, b) => b.at - a.at);
}

// Removes the values an import added that are still untouched, and the habits it created once
// nothing else is logged for them. Values you edited or logged yourself stay.
export function undoImport(db: Workspace, id: string): Workspace {
  const log: Workspace['log'] = {};
  for (const [day, marks] of Object.entries(db.log)) {
    const keep = Object.fromEntries(Object.entries(marks).filter(([, mark]) => mark.src !== id));
    if (Object.keys(keep).length) log[day] = keep;
  }
  const used = new Set(Object.values(log).flatMap((marks) => Object.keys(marks)));
  return {
    ...db,
    log,
    // A habit the import created stays if you have logged it since, as an ordinary habit.
    habits: db.habits
      .filter((h) => h.src !== id || used.has(h.id))
      .map((h) => {
        if (h.src !== id) return h;
        const { src: _import, ...rest } = h;
        return rest;
      }),
  };
}
