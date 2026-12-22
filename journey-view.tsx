// Journey: chapters with carry-forward, twelve-month trends and milestones.
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native';
import { duration, key, prettyDay, validDate, type Chapter } from './model';
import {
  chapterSummary,
  closeChapter,
  closedChapters,
  currentGoals,
  currentHabits,
  direction,
  milestones,
  milestoneView,
  monthlyTrends,
  openChapters,
  removeChapter,
  reopenChapter,
  saveChapter,
} from './journey';
import { readLocal, writeLocal } from './storage';
import { MiniBar } from './roadmap-parts';
import {
  Btn,
  Caption,
  Card,
  Choices,
  Col,
  Field,
  Press,
  Row,
  Txt,
  styles,
  useApp,
  type Dialog,
} from './ui';

const shortDate = (day: string) =>
  prettyDay(day, { day: 'numeric', month: 'short', year: 'numeric' });
const monthName = (month: string) =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString('en-US', { month: 'short' });
const hours = (minutes: number) => `${Math.round(minutes / 6) / 10} h`;
const percent = (value: number) => `${Math.round(value * 100)}%`;

// Achievements can be hidden on a device; the milestones themselves are always computed.
const SHOW_KEY = 'spark-os:achievements';
let showAchievements = true;
const listeners = new Set<() => void>();
function useAchievements() {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    readLocal(SHOW_KEY)
      .then((saved) => {
        if (typeof saved === 'boolean' && saved !== showAchievements) {
          showAchievements = saved;
          listeners.forEach((fn) => fn());
        }
      })
      .catch(() => {});
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return {
    shown: showAchievements,
    set: (value: boolean) => {
      showAchievements = value;
      void writeLocal(SHOW_KEY, value).catch(() => {});
      listeners.forEach((fn) => fn());
    },
  };
}

function CheckRow({
  label,
  detail,
  checked,
  onToggle,
}: {
  label: string;
  detail?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const { c } = useApp();
  return (
    <Press label={`${checked ? 'Untick' : 'Tick'} ${label}`} onPress={onToggle}>
      <Row gap={10} style={{ minHeight: 36 }}>
        <View
          style={[
            styles.center,
            {
              width: 20,
              height: 20,
              borderRadius: 6,
              borderWidth: checked ? 0 : 1.5,
              borderColor: c.rule,
              backgroundColor: checked ? c.accent : 'transparent',
            },
          ]}
        >
          {checked && <Check size={13} strokeWidth={3} color={c.paper} />}
        </View>
        <Col flex={1}>
          <Txt size={14} w={2}>
            {label}
          </Txt>
          {!!detail && (
            <Txt size={12} color={c.sub}>
              {detail}
            </Txt>
          )}
        </Col>
      </Row>
    </Press>
  );
}

// "Semester 4" → "Semester 5"; anything else gets "next".
const nextName = (name: string) => {
  const match = name.match(/^(.*?)(\d+)(\D*)$/);
  return match ? `${match[1]}${Number(match[2]) + 1}${match[3]}` : `${name} · next`;
};

export function ChapterForm({ id, copy }: Dialog) {
  const { db, c, today, change, close, notify, open } = useApp();
  const existing = db.chapters.find((x) => x.id === id);
  const closing = copy === 'close' && existing && !existing.closed;
  const [name, setName] = useState(existing?.name ?? '');
  const [start, setStart] = useState(existing?.start ?? today);
  const [end, setEnd] = useState(existing?.end ?? '');
  const [goals, setGoals] = useState<string[]>(() =>
    db.goals.filter((g) => g.chapter === id).map((g) => g.id),
  );
  const [habits, setHabits] = useState<string[]>(() =>
    db.habits.filter((h) => h.chapter === id).map((h) => h.id),
  );
  const [carry, setCarry] = useState<string[]>(() =>
    db.habits.filter((h) => h.chapter === id).map((h) => h.id),
  );
  const others = openChapters(db).filter((x) => x.id !== id);
  const [into, setInto] = useState<string>('new');
  const [nextTitle, setNextTitle] = useState(() => (existing ? nextName(existing.name) : ''));
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((x) => x !== value) : [...list, value];

  if (closing && existing) {
    const mine = [
      ...db.goals
        .filter((g) => g.chapter === id)
        .map((g) => ({ id: g.id, label: g.name, kind: 'Goal' })),
      ...db.habits
        .filter((h) => h.chapter === id)
        .map((h) => ({ id: h.id, label: h.name, kind: 'Habit' })),
    ];
    const options = ['New chapter', ...others.map((x) => x.name), 'No chapter'];
    const picked =
      into === 'new'
        ? 'New chapter'
        : into === 'none'
          ? 'No chapter'
          : (others.find((x) => x.id === into)?.name ?? 'New chapter');
    const finish = () => {
      if (into === 'new' && !nextTitle.trim()) return setError('Name the next chapter.');
      const target: string | Chapter | null =
        into === 'new'
          ? { id: key(), name: nextTitle.trim().slice(0, 60), start: today }
          : into === 'none'
            ? null
            : into;
      change((s) => closeChapter(s, existing.id, { carry, into: target, today }));
      close();
      notify(`${existing.name} closed · ${carry.length} carried forward`);
    };
    return (
      <>
        <Txt size={13} color={c.sub}>
          Choose what continues. Everything you leave unticked is archived with “{existing.name}”:
          it leaves Today, Goals and recommendations, and its history stays for review.
        </Txt>
        {mine.length ? (
          <Col gap={2}>
            {mine.map((item) => (
              <CheckRow
                key={item.id}
                label={item.label}
                detail={item.kind}
                checked={carry.includes(item.id)}
                onToggle={() => setCarry((list) => toggle(list, item.id))}
              />
            ))}
          </Col>
        ) : (
          <Txt size={13} color={c.sub}>
            This chapter has no goals or habits yet.
          </Txt>
        )}
        <Caption>Carry into</Caption>
        <Choices
          options={options}
          value={picked}
          onPick={(value) =>
            setInto(
              value === 'New chapter'
                ? 'new'
                : value === 'No chapter'
                  ? 'none'
                  : (others.find((x) => x.name === value)?.id ?? 'new'),
            )
          }
        />
        {into === 'new' && (
          <Field label="Next chapter" value={nextTitle} onChangeText={setNextTitle} />
        )}
        {!!error && <Txt color={c.red}>{error}</Txt>}
        <Btn title="Close chapter" onPress={finish} />
        <Btn tone="text" title="Cancel" onPress={() => open({ kind: 'journey' })} />
      </>
    );
  }

  const goalChoices = db.goals.filter(
    (g) => g.chapter === id || !g.chapter || currentGoals(db).includes(g),
  );
  const habitChoices = db.habits.filter((h) => h.chapter === id || currentHabits(db).includes(h));
  const save = () => {
    const words = name.trim().slice(0, 60);
    if (!words) return setError('Name the chapter, for example “Semester 4”.');
    if (!validDate(start)) return setError('Start must be a YYYY-MM-DD date.');
    if (end && (!validDate(end) || end < start))
      return setError('End must be a date on or after the start.');
    const chapter: Chapter = {
      id: existing?.id ?? key(),
      name: words,
      start,
      ...(end ? { end } : {}),
      ...(existing?.closed ? { closed: true } : {}),
    };
    change((s) => saveChapter(s, chapter, { goals, habits }));
    notify(existing ? 'Chapter saved' : 'Chapter started');
    open({ kind: 'journey' });
  };
  return (
    <>
      <Field label="Chapter name" placeholder="Semester 4" value={name} onChangeText={setName} />
      <Row gap={10}>
        <Col flex={1}>
          <Field label="Starts · YYYY-MM-DD" value={start} onChangeText={setStart} maxLength={10} />
        </Col>
        <Col flex={1}>
          <Field
            label="Ends (optional)"
            value={end}
            onChangeText={setEnd}
            maxLength={10}
            placeholder="2027-06-30"
          />
        </Col>
      </Row>
      <Caption>Goals in this chapter</Caption>
      {goalChoices.length ? (
        goalChoices.map((g) => (
          <CheckRow
            key={g.id}
            label={g.name}
            detail={
              g.chapter && g.chapter !== id
                ? `Now in ${db.chapters.find((x) => x.id === g.chapter)?.name}`
                : undefined
            }
            checked={goals.includes(g.id)}
            onToggle={() => setGoals((list) => toggle(list, g.id))}
          />
        ))
      ) : (
        <Txt size={13} color={c.sub}>
          No goals yet.
        </Txt>
      )}
      <Caption>Habits in this chapter</Caption>
      {habitChoices.length ? (
        habitChoices.map((h) => (
          <CheckRow
            key={h.id}
            label={h.name}
            detail={
              h.chapter && h.chapter !== id
                ? `Now in ${db.chapters.find((x) => x.id === h.chapter)?.name}`
                : undefined
            }
            checked={habits.includes(h.id)}
            onToggle={() => setHabits((list) => toggle(list, h.id))}
          />
        ))
      ) : (
        <Txt size={13} color={c.sub}>
          No habits yet.
        </Txt>
      )}
      <Txt size={12} color={c.sub}>
        Goals and habits outside any chapter are always current. A chapter only matters when you
        close it.
      </Txt>
      {!!error && <Txt color={c.red}>{error}</Txt>}
      <Btn title={existing ? 'Save chapter' : 'Start chapter'} onPress={save} />
      {existing && !existing.closed && (
        <Btn
          tone="line"
          title="Close this chapter…"
          onPress={() => open({ kind: 'chapter', id: existing.id, copy: 'close' })}
        />
      )}
      {existing && (
        <Btn
          tone={deleting ? 'danger' : 'text'}
          title={deleting ? 'Confirm delete chapter' : 'Delete chapter'}
          onPress={() => {
            if (!deleting) return setDeleting(true);
            change((s) => removeChapter(s, existing.id));
            notify('Chapter deleted · its goals and habits stay');
            open({ kind: 'journey' });
          }}
        />
      )}
    </>
  );
}

function ChapterCard({ chapter }: { chapter: Chapter }) {
  const { db, c, today, open, change, notify } = useApp();
  const summary = chapterSummary(db, chapter, today);
  const range = chapter.closed
    ? `${shortDate(summary.from)} – ${shortDate(summary.to)}`
    : chapter.end
      ? `${shortDate(chapter.start)} – ${shortDate(chapter.end)}`
      : `Since ${shortDate(chapter.start)}`;
  return (
    <Col gap={8} style={{ padding: 14, borderRadius: 14, backgroundColor: c.wash }}>
      <Row gap={8}>
        <Col flex={1} gap={2}>
          <Txt size={15} w={3}>
            {chapter.name}
          </Txt>
          <Txt size={12} color={c.sub}>
            {range} · {summary.days} days{chapter.closed ? ' · closed' : ''}
          </Txt>
        </Col>
        <Btn
          small
          tone="line"
          title="Edit"
          label={`Edit chapter ${chapter.name}`}
          onPress={() => open({ kind: 'chapter', id: chapter.id })}
        />
      </Row>
      {summary.goals.map(({ goal, done, target }) => (
        <Row key={goal.id} gap={8}>
          <Txt size={13} style={styles.flex} lines={1}>
            {goal.name}
          </Txt>
          <MiniBar value={Math.min(1, done / target)} color={c.accent} width={70} />
          <Txt size={12} color={c.sub} style={{ width: 52, textAlign: 'right' }}>
            {done}/{target}
          </Txt>
        </Row>
      ))}
      {summary.habits.map((row) => (
        <Row key={row.habit.id} gap={8}>
          <Txt size={13} style={styles.flex} lines={1}>
            {row.habit.name}
          </Txt>
          <MiniBar value={row.days ? row.met / row.days : 0} color={c.violet} width={70} />
          <Txt size={12} color={c.sub} style={{ width: 52, textAlign: 'right' }}>
            {row.met}/{row.days} d
          </Txt>
        </Row>
      ))}
      <Txt size={12} color={c.sub}>
        {hours(summary.focus)} focused in these dates
        {summary.goals.length ? ` · ${hours(summary.goalFocus)} on its goals` : ''} ·{' '}
        {summary.tasksDone} activities done
      </Txt>
      {chapter.closed ? (
        <Btn
          small
          tone="text"
          title="Reopen chapter"
          onPress={() => {
            change((s) => reopenChapter(s, chapter.id));
            notify(`${chapter.name} reopened`);
          }}
        />
      ) : (
        <Btn
          small
          tone="line"
          title="Close chapter…"
          label={`Close chapter ${chapter.name}`}
          onPress={() => open({ kind: 'chapter', id: chapter.id, copy: 'close' })}
        />
      )}
    </Col>
  );
}

function Trends() {
  const { db, c, today } = useApp();
  const rows = useMemo(() => monthlyTrends(db, today, 12), [db, today]);
  const tracked = db.habits.filter((h) => rows.some((r) => r.habits[h.id]?.logged));
  const maxFocus = Math.max(1, ...rows.map((r) => r.focus));
  const Arrow = ({ values }: { values: number[] }) => {
    const way = direction(values);
    if (!way) return null;
    const Icon = way === 'up' ? TrendingUp : way === 'down' ? TrendingDown : Minus;
    return <Icon size={15} color={way === 'up' ? c.accent : way === 'down' ? c.red : c.sub} />;
  };
  const Bars = ({
    values,
    max,
    color,
    label,
  }: {
    values: number[];
    max: number;
    color: string;
    label: (v: number, i: number) => string;
  }) => (
    <Row gap={3} style={{ alignItems: 'flex-end', height: 46 }}>
      {values.map((value, i) => (
        <View
          key={rows[i].month}
          accessibilityLabel={label(value, i)}
          style={{
            flex: 1,
            height: Math.max(2, Math.round((value / max) * 44)),
            borderRadius: 3,
            backgroundColor: value ? color : c.wash,
            opacity: i === values.length - 1 ? 1 : 0.75,
          }}
        />
      ))}
    </Row>
  );
  return (
    <Col gap={14}>
      <Row gap={3}>
        {rows.map((r) => (
          <Txt key={r.month} size={10} color={c.faint} style={{ flex: 1, textAlign: 'center' }}>
            {monthName(r.month)[0]}
          </Txt>
        ))}
      </Row>
      <Col gap={6}>
        <Row gap={8}>
          <Txt size={13} w={2} style={styles.flex}>
            Focus time
          </Txt>
          <Arrow values={rows.map((r) => r.focus)} />
          <Txt size={12} color={c.sub}>
            {hours(rows[rows.length - 1].focus)} this month
          </Txt>
        </Row>
        <Bars
          values={rows.map((r) => r.focus)}
          max={maxFocus}
          color={c.accent}
          label={(v, i) => `${monthName(rows[i].month)}: ${hours(v)} focus`}
        />
      </Col>
      {tracked.map((h) => {
        const rates = rows.map((r) => {
          const row = r.habits[h.id];
          return row && row.days ? row.met / row.days : 0;
        });
        const last = rows[rows.length - 1].habits[h.id];
        const average = last && last.logged ? last.total / last.logged : 0;
        return (
          <Col key={h.id} gap={6}>
            <Row gap={8}>
              <Txt size={13} w={2} style={styles.flex} lines={1}>
                {h.name}
              </Txt>
              <Arrow values={rates} />
              <Txt size={12} color={c.sub}>
                {percent(rates[rates.length - 1])} of days · avg{' '}
                {h.unit === 'min'
                  ? duration(Math.round(average))
                  : `${Math.round(average).toLocaleString('en-IN')} ${h.unit}`}
              </Txt>
            </Row>
            <Bars
              values={rates}
              max={1}
              color={c.violet}
              label={(v, i) => `${monthName(rows[i].month)}: target met on ${percent(v)} of days`}
            />
          </Col>
        );
      })}
      {db.plans.length > 0 && (
        <Col gap={6}>
          <Row gap={8}>
            <Txt size={13} w={2} style={styles.flex}>
              Roadmap items finished
            </Txt>
            <Arrow values={rows.map((r) => r.items)} />
            <Txt size={12} color={c.sub}>
              {rows[rows.length - 1].items} this month
            </Txt>
          </Row>
          <Bars
            values={rows.map((r) => r.items)}
            max={Math.max(1, ...rows.map((r) => r.items))}
            color={c.amber}
            label={(v, i) => `${monthName(rows[i].month)}: ${v} items`}
          />
        </Col>
      )}
      <Txt size={11} color={c.faint}>
        Last 12 months. Habit bars show the share of days the target was met; arrows compare the
        last three months with the three before.
      </Txt>
    </Col>
  );
}

function Milestones() {
  const { db, c, today } = useApp();
  const achievements = useAchievements();
  const { reached, next } = useMemo(() => milestoneView(milestones(db, today)), [db, today]);
  const [all, showAll] = useState(false);
  return (
    <Col gap={10}>
      <Row gap={8}>
        <Caption>Milestones</Caption>
        <View style={{ flex: 1 }} />
        <Choices
          options={['Show', 'Hide'] as const}
          value={achievements.shown ? 'Show' : 'Hide'}
          onPick={(value) => achievements.set(value === 'Show')}
        />
      </Row>
      {!achievements.shown ? (
        <Txt size={12} color={c.sub}>
          Achievements are hidden on this device.
        </Txt>
      ) : (
        <>
          {next.map((m) => (
            <Col key={m.id} gap={4}>
              <Row gap={8}>
                <Txt size={13} w={2} style={styles.flex}>
                  {m.title}
                </Txt>
                <Txt size={12} color={c.sub}>
                  {percent(Math.min(1, m.progress))}
                </Txt>
              </Row>
              <MiniBar value={Math.min(1, m.progress)} color={c.amber} width="100%" />
              <Txt size={12} color={c.sub}>
                {m.detail}
              </Txt>
            </Col>
          ))}
          {(all ? reached : reached.slice(0, 6)).map((m) => (
            <Row key={m.id} gap={10}>
              <Award size={18} color={c.amber} />
              <Col flex={1}>
                <Txt size={13} w={2}>
                  {m.title}
                </Txt>
                <Txt size={12} color={c.sub}>
                  {m.when ? `${shortDate(m.when)} · ` : ''}
                  {m.detail}
                </Txt>
              </Col>
            </Row>
          ))}
          {reached.length > 6 && (
            <Btn
              small
              tone="text"
              icon={all ? ChevronUp : ChevronDown}
              title={all ? 'Show fewer' : `Show all ${reached.length} reached`}
              onPress={() => showAll((v) => !v)}
            />
          )}
          {!reached.length && !next.length && (
            <Txt size={12} color={c.sub}>
              Log habits or focus sessions to start collecting milestones.
            </Txt>
          )}
        </>
      )}
    </Col>
  );
}

export function JourneyView() {
  const { db, c, open } = useApp();
  const current = openChapters(db);
  const past = closedChapters(db);
  return (
    <>
      <Txt size={13} color={c.sub}>
        Chapters keep each part of life — a semester, an internship — together. Closing one archives
        what you do not carry forward, without changing its history.
      </Txt>
      <Caption>Current chapters</Caption>
      {current.map((chapter) => (
        <ChapterCard key={chapter.id} chapter={chapter} />
      ))}
      {!current.length && (
        <Txt size={13} color={c.sub}>
          No open chapter. Start one for this semester to group its goals and habits.
        </Txt>
      )}
      <Btn tone="soft" icon={Plus} title="New chapter" onPress={() => open({ kind: 'chapter' })} />
      {past.length > 0 && <Caption>Closed chapters</Caption>}
      {past.map((chapter) => (
        <ChapterCard key={chapter.id} chapter={chapter} />
      ))}
      <Caption>Long-term trends</Caption>
      <Trends />
      <Milestones />
    </>
  );
}

// Review tab: the current chapter, this month's focus and the closest milestone.
export function JourneyCard() {
  const { db, c, today, open } = useApp();
  const achievements = useAchievements();
  const rows = useMemo(() => monthlyTrends(db, today, 6), [db, today]);
  const next = useMemo(() => milestoneView(milestones(db, today)).next[0], [db, today]);
  const chapter = openChapters(db)[0];
  const focus = rows.map((r) => r.focus);
  const way = direction(focus);
  return (
    <Card gap={10}>
      <Row gap={8}>
        <Col flex={1} gap={2}>
          <Caption>Journey</Caption>
          <Txt size={17} w={3}>
            {chapter ? chapter.name : 'No chapter yet'}
          </Txt>
          <Txt size={12} color={c.sub}>
            {chapter ? `Since ${shortDate(chapter.start)}` : 'Group a semester’s goals and habits'}
          </Txt>
        </Col>
      </Row>
      <Txt size={13} color={c.sub}>
        {hours(focus[focus.length - 1] ?? 0)} focus this month
        {way
          ? ` · ${way === 'up' ? 'rising' : way === 'down' ? 'falling' : 'steady'} over 3 months`
          : ''}
      </Txt>
      {achievements.shown && next && (
        <Col gap={4}>
          <Row gap={6}>
            <Award size={14} color={c.amber} />
            <Txt size={13} w={2} style={styles.flex}>
              Next: {next.title}
            </Txt>
            <Txt size={12} color={c.sub}>
              {percent(Math.min(1, next.progress))}
            </Txt>
          </Row>
          <MiniBar value={Math.min(1, next.progress)} color={c.amber} width="100%" />
        </Col>
      )}
      <Btn small tone="line" title="Open journey" onPress={() => open({ kind: 'journey' })} />
    </Card>
  );
}
