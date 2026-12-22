// Settings → Import habit history: preview a CSV of daily values, choose where each column goes,
// then import. Earlier imports are listed here with an undo.
import React, { useMemo, useState } from 'react';
import { Platform, TextInput } from 'react-native';
import { FileUp, Undo2 } from 'lucide-react-native';
import { duration, prettyDay } from './model';
import {
  applyImport,
  defaultChoice,
  fitsColumn,
  importsIn,
  newImportId,
  planImport,
  readHistory,
  undoImport,
  type ColumnChoice,
  type History,
  type HistoryColumn,
} from './history';
import { Btn, Caption, Choices, Col, Field, Row, Txt, families, useApp } from './ui';

const thousands = (n: number) => n.toLocaleString('en-IN');
const shortDate = (day: string) =>
  prettyDay(day, { day: 'numeric', month: 'short', year: 'numeric' });

export function ImportForm() {
  const { db, c, change, notify, today } = useApp();
  const [history, setHistory] = useState<History | null>(null);
  const [choices, setChoices] = useState<ColumnChoice[]>([]);
  const [error, setError] = useState('');
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [undoing, setUndoing] = useState('');
  const [done, setDone] = useState('');
  const id = useMemo(() => newImportId(), [history]);
  const plan = history ? planImport(db, history, choices, id) : null;
  const earlier = importsIn(db);

  const read = (text: string) => {
    try {
      const next = readHistory(text, db, today);
      setHistory(next);
      setChoices(next.columns.map(defaultChoice));
      setError('');
      setPasting(false);
    } catch (problem) {
      setHistory(null);
      setError(problem instanceof Error ? problem.message : 'This file could not be read.');
    }
  };
  const pick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) return setError('Choose a CSV under 5 MB.');
      read(await file.text());
    };
    input.click();
  };
  const update = (index: number, fields: Partial<ColumnChoice>) =>
    setChoices((list) =>
      list.map((choice, i) => (i === index ? { ...choice, ...fields } : choice)),
    );
  const run = () => {
    if (!history || !plan?.entries.length) return;
    const count = plan.entries.length;
    // Planned again against the latest workspace, so a value logged meanwhile is kept.
    change((s) => applyImport(s, planImport(s, history, choices, id)));
    setHistory(null);
    setDone(`Imported ${thousands(count)} values. They are in Track and Journey now.`);
    notify(`Imported ${thousands(count)} values`);
  };

  return (
    <>
      <Txt size={13} color={c.sub}>
        Bring in a CSV with a Date column (YYYY-MM-DD) and one column per habit, such as “Naam jaap
        (repetitions)” or “Sleep (hours)”. “NO” counts as zero and “UNKNOWN” or an empty cell stays
        empty. Hours are stored as minutes. Days you have already logged are never overwritten.
      </Txt>
      {!!done && !history && (
        <Txt size={14} w={2} color={c.accent}>
          {done}
        </Txt>
      )}
      {!history && (
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {Platform.OS === 'web' && <Btn icon={FileUp} title="Choose CSV file" onPress={pick} />}
          <Btn tone="line" title="Paste CSV text" onPress={() => setPasting((v) => !v)} />
        </Row>
      )}
      {pasting && !history && (
        <Col gap={8}>
          <TextInput
            accessibilityLabel="CSV text"
            multiline
            value={pasted}
            onChangeText={setPasted}
            placeholder={'Date,Naam jaap (repetitions),Sleep (hours)\n2026-12-19,2121,7.5'}
            placeholderTextColor={c.faint}
            maxLength={2_000_000}
            style={{
              minHeight: 140,
              color: c.ink,
              backgroundColor: c.base,
              borderWidth: 1,
              borderColor: c.rule,
              borderRadius: 11,
              padding: 12,
              fontFamily: families[0],
              fontSize: 13,
              textAlignVertical: 'top',
            }}
          />
          <Btn
            tone="soft"
            title="Preview pasted text"
            disabled={!pasted.trim()}
            onPress={() => read(pasted)}
          />
        </Col>
      )}
      {!!error && (
        <Txt size={13} color={c.red}>
          {error}
        </Txt>
      )}
      {history && plan && (
        <Col gap={14}>
          <Col gap={4}>
            <Txt size={15} w={3}>
              {thousands(history.rows)} days · {shortDate(history.first)} –{' '}
              {shortDate(history.last)}
            </Txt>
            {history.problems.slice(0, 4).map((problem) => (
              <Txt key={problem} size={12} color={c.amber}>
                {problem}
              </Txt>
            ))}
            {history.problems.length > 4 && (
              <Txt size={12} color={c.amber}>
                …and {history.problems.length - 4} more skipped lines.
              </Txt>
            )}
          </Col>
          {history.columns.map((column, i) => (
            <ColumnPreview
              key={column.index}
              column={column}
              choice={choices[i]}
              added={
                choices[i]?.into === 'skip'
                  ? 0
                  : (plan.byHabit[
                      choices[i]?.into === 'new' ? `${id}-${column.index}` : choices[i]?.into
                    ] ?? 0)
              }
              onChange={(fields) => update(i, fields)}
            />
          ))}
          <Txt size={13} w={2}>
            Adds {thousands(plan.entries.length)} values
            {plan.habits.length
              ? ` and ${plan.habits.length} new habit${plan.habits.length === 1 ? '' : 's'}`
              : ''}
            {plan.held ? ` · ${thousands(plan.held)} held for review` : ''}
            {plan.kept ? ` · ${thousands(plan.kept)} days already logged, kept as they are` : ''}.
          </Txt>
          <Btn
            title={`Import ${thousands(plan.entries.length)} values`}
            disabled={!plan.entries.length}
            onPress={run}
          />
          <Btn tone="text" title="Cancel" onPress={() => setHistory(null)} />
        </Col>
      )}
      {!history && earlier.length > 0 && (
        <Col gap={10}>
          <Caption>Earlier imports</Caption>
          {earlier.map((entry) => (
            <Col key={entry.id} gap={6}>
              <Txt size={13} w={2}>
                {entry.at ? shortDate(new Date(entry.at).toISOString().slice(0, 10)) : 'Import'} ·{' '}
                {thousands(entry.values)} values · {entry.habits} habit
                {entry.habits === 1 ? '' : 's'}
                {entry.from ? ` · ${shortDate(entry.from)} – ${shortDate(entry.to)}` : ''}
              </Txt>
              <Btn
                small
                tone={undoing === entry.id ? 'danger' : 'line'}
                icon={Undo2}
                title={undoing === entry.id ? 'Confirm undo import' : 'Undo this import'}
                onPress={() => {
                  if (undoing !== entry.id) return setUndoing(entry.id);
                  change((s) => undoImport(s, entry.id));
                  setUndoing('');
                  notify('Import undone · values you edited were kept');
                }}
              />
            </Col>
          ))}
          <Txt size={12} color={c.sub}>
            Undo removes the values that import added and are still unchanged, plus the habits it
            created if nothing else is logged for them.
          </Txt>
        </Col>
      )}
    </>
  );
}

function ColumnPreview({
  column,
  choice,
  added,
  onChange,
}: {
  column: HistoryColumn;
  choice: ColumnChoice | undefined;
  added: number;
  onChange: (fields: Partial<ColumnChoice>) => void;
}) {
  const { db, c } = useApp();
  if (!choice) return null;
  const fitting = db.habits.filter((h) => fitsColumn(column, h));
  const NEW = 'New habit';
  const SKIP = 'Skip';
  const options = [NEW, ...fitting.map((h) => `Add to ${h.name}`), SKIP];
  const value =
    choice.into === 'new'
      ? NEW
      : choice.into === 'skip'
        ? SKIP
        : `Add to ${db.habits.find((h) => h.id === choice.into)?.name ?? ''}`;
  const example = column.cells.find((cell) => cell.kind === 'ambiguous');
  const counts = column.counts;
  const shown = (minutes: number) =>
    column.unit === 'min' ? duration(minutes) : thousands(minutes);
  return (
    <Col gap={10} style={{ padding: 14, borderRadius: 14, backgroundColor: c.wash }}>
      <Row gap={8}>
        <Txt size={15} w={3} style={{ flex: 1 }}>
          {column.header}
        </Txt>
        <Txt size={12} w={2} color={c.accent}>
          {thousands(added)} to add
        </Txt>
      </Row>
      <Choices
        options={options}
        value={value}
        onPick={(picked) =>
          onChange({
            into:
              picked === NEW
                ? 'new'
                : picked === SKIP
                  ? 'skip'
                  : (fitting.find((h) => `Add to ${h.name}` === picked)?.id ?? 'new'),
          })
        }
      />
      {choice.into === 'new' && (
        <Row gap={10} style={{ alignItems: 'flex-start' }}>
          <Col flex={1}>
            <Field
              label={`Habit name · ${column.header}`}
              value={choice.name}
              onChangeText={(name) => onChange({ name })}
            />
          </Col>
          <Col style={{ width: 130 }}>
            <Field
              label={`Daily target · ${column.unit}`}
              value={String(choice.target || '')}
              keyboardType="number-pad"
              onChangeText={(text) => onChange({ target: Number(text.replace(/\D/g, '')) || 0 })}
              hint={
                column.unit === 'min' && choice.target >= 60 ? duration(choice.target) : undefined
              }
            />
          </Col>
        </Row>
      )}
      <Txt size={12} color={c.sub}>
        {thousands(counts.value + counts.ambiguous + counts.unusual)} number
        {counts.value + counts.ambiguous + counts.unusual === 1 ? '' : 's'}
        {counts.zero ? ` · ${counts.zero} “NO” as zero` : ''}
        {counts.missing ? ` · ${counts.missing} unknown left empty` : ''}
        {counts.invalid ? ` · ${counts.invalid} unreadable left out` : ''}
        {column.hours ? ' · hours stored as minutes' : ''}
        {/study|work/i.test(column.name)
          ? ' · kept as its own habit, separate from focus sessions'
          : ''}
      </Txt>
      {counts.ambiguous > 0 && example && (
        <Col gap={6}>
          <Txt size={13} w={2} color={c.amber}>
            {counts.ambiguous} values like {example.raw} could mean {shown(example.amount!)}{' '}
            (decimal hours) or {shown(example.clock!)} (hours.minutes).
          </Txt>
          <Choices
            options={['Hold for review', 'Decimal hours', 'Hours.minutes'] as const}
            value={
              choice.ambiguous === 'decimal'
                ? 'Decimal hours'
                : choice.ambiguous === 'clock'
                  ? 'Hours.minutes'
                  : 'Hold for review'
            }
            onPick={(picked) =>
              onChange({
                ambiguous:
                  picked === 'Decimal hours'
                    ? 'decimal'
                    : picked === 'Hours.minutes'
                      ? 'clock'
                      : 'hold',
              })
            }
          />
        </Col>
      )}
      {counts.unusual > 0 && (
        <Col gap={6}>
          <Txt size={13} w={2} color={c.amber}>
            {counts.unusual} values are more than five times the usual amount.
          </Txt>
          <Choices
            options={['Leave out', 'Import them'] as const}
            value={choice.unusual ? 'Import them' : 'Leave out'}
            onPick={(picked) => onChange({ unusual: picked === 'Import them' })}
          />
        </Col>
      )}
    </Col>
  );
}
