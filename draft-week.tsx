// Plan → Draft week: tell SPARK when you can study on each day, choose how many blocks each
// goal gets, and it fills only those windows (around everything already planned).
import React, { useEffect, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Copy, Minus, Plus, Sparkles, X } from 'lucide-react-native';
import { duration, hourMinute, localDate, type Task } from './model';
import {
  SHORTEST,
  goalRequest,
  readTime,
  goalSuggestions,
  roadmapRequests,
  smartDraft,
  type Window,
} from './planner';
import { useDraftPrefs } from './prefs';
import {
  Btn,
  Caption,
  Card,
  Choices,
  Col,
  IconBtn,
  Press,
  Row,
  Txt,
  families,
  styles,
  useApp,
} from './ui';

type Slot = { from: string; to: string };
const MOST_WINDOWS = 6;
const weekday = (day: string) => localDate(day).getDay();
const label = (day: string) =>
  `${localDate(day).toLocaleDateString('en-US', { weekday: 'short' })} ${Number(day.slice(8))}`;

const LENGTHS = ['Whole window', '30 min', '45 min', '1h', '1h 30m', '2h'] as const;
const lengthMinutes: Record<(typeof LENGTHS)[number], number> = {
  'Whole window': 0,
  '30 min': 30,
  '45 min': 45,
  '1h': 60,
  '1h 30m': 90,
  '2h': 120,
};

export function DraftPanel({
  dates,
  onDraft,
  onClose,
}: {
  dates: string[];
  onDraft: (tasks: Task[], unplaced: Array<{ title: string; count: number }>) => void;
  onClose: () => void;
}) {
  const { db, c, today, now, mobile } = useApp();
  const { prefs, save } = useDraftPrefs();
  const days = dates.filter((d) => d >= today && !db.busy[d]);
  const routine: Slot = {
    from: hourMinute(Math.min(db.wake + 30, db.bed - 60)),
    to: hourMinute(Math.max(db.bed - 30, db.wake + 60)),
  };
  const fromPrefs = () =>
    Object.fromEntries(
      days.map((d) => {
        const saved = prefs?.windows[weekday(d)];
        return [
          d,
          saved ? saved.map(([a, b]) => ({ from: hourMinute(a), to: hourMinute(b) })) : [routine],
        ];
      }),
    ) as Record<string, Slot[]>;
  const [slots, setSlots] = useState<Record<string, Slot[]>>(fromPrefs);
  const [touched, touch] = useState(false);
  const [minutes, setMinutes] = useState(prefs?.minutes ?? 0);
  const [perDay, setPerDay] = useState(prefs?.perDay ?? 4);
  const [items, setItems] = useState(prefs?.items ?? true);
  const [error, setError] = useState('');
  // Saved windows arrive a moment after opening; use them unless you have already edited.
  useEffect(() => {
    if (!prefs || touched) return;
    setSlots(fromPrefs());
    setMinutes(prefs.minutes);
    setPerDay(prefs.perDay);
    setItems(prefs.items);
  }, [prefs]);
  const goals = useMemo(() => goalSuggestions(db, dates, today), [db, dates, today]);
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(goals.map((g) => [g.goal.id, g.suggested])),
  );
  const whole = minutes === 0;
  const roadmap = roadmapRequests(db, dates, today, whole ? 60 : minutes);
  const requests = [
    ...goals
      .filter((g) => (counts[g.goal.id] ?? 0) > 0)
      .map((g) => goalRequest(g.goal, counts[g.goal.id], whole ? 60 : minutes)),
    ...(items ? roadmap : []),
  ];
  const total = requests.reduce((n, r) => n + r.count, 0);
  const edit = (day: string, list: Slot[]) => {
    touch(true);
    setError('');
    setSlots((all) => ({ ...all, [day]: list }));
  };
  // A new window starts an hour after the last one ends, an hour long.
  const nextWindow = (list: Slot[]): Slot => {
    const last = list.length ? readTime(list[list.length - 1].to) : -1;
    const start = last >= 0 ? Math.min(last + 60, 22 * 60) : readTime(routine.from);
    return { from: hourMinute(start), to: hourMinute(Math.min(start + 60, 23 * 60 + 59)) };
  };
  const copyEverywhere = (source: string) => {
    touch(true);
    setError('');
    setSlots((all) =>
      Object.fromEntries(days.map((d) => [d, (all[source] ?? []).map((s) => ({ ...s }))])),
    );
  };
  const draft = () => {
    const windows: Record<string, Window[]> = {};
    for (const day of days) {
      const list: Window[] = [];
      for (const [i, slot] of (slots[day] ?? []).entries()) {
        if (!slot.from.trim() && !slot.to.trim()) continue; // an empty window is simply ignored
        const from = readTime(slot.from);
        const to = readTime(slot.to);
        if (from < 0 || to < 0)
          return setError(
            `${label(day)}, window ${i + 1}: enter a start and an end, such as 19:00 and 20:30.`,
          );
        if (to <= from)
          return setError(`${label(day)}, window ${i + 1}: the end must come after the start.`);
        list.push([from, to]);
      }
      windows[day] = list;
    }
    const time = new Date(now);
    const result = smartDraft(
      db,
      dates,
      today,
      time.getHours() * 60 + time.getMinutes(),
      requests,
      { windows, perDay, gap: whole ? 0 : 10, fill: whole },
    );
    const remembered = { ...(prefs?.windows ?? {}) };
    for (const day of days) remembered[weekday(day)] = windows[day];
    save({ windows: remembered, minutes, perDay, items });
    if (!result.tasks.length)
      return setError(
        'Nothing fits: these windows are already taken by activities, or too short. Widen a window or add one.',
      );
    onDraft(result.tasks, result.unplaced);
  };
  const field = (value: string, onChange: (text: string) => void, name: string) => (
    <TextInput
      accessibilityLabel={name}
      value={value}
      onChangeText={onChange}
      // A time typed as 835 or 9pm reads back as 08:35 or 21:00 when you leave the field.
      onBlur={() => {
        const minutes = readTime(value);
        if (minutes >= 0 && minutes < 1440 && hourMinute(minutes) !== value)
          onChange(hourMinute(minutes));
      }}
      maxLength={8}
      placeholder="HH:MM"
      placeholderTextColor={c.faint}
      style={{
        width: 64,
        color: c.ink,
        backgroundColor: c.base,
        borderWidth: 1,
        borderColor: value.trim() && readTime(value) < 0 ? c.red : c.rule,
        borderRadius: 9,
        paddingHorizontal: 8,
        paddingVertical: 6,
        fontSize: 14,
        fontFamily: families[1],
        textAlign: 'center',
      }}
    />
  );
  return (
    <Card gap={14}>
      <Row gap={8}>
        <Sparkles size={18} color={c.accent} />
        <Txt size={16} w={3} style={styles.flex}>
          Draft your study week
        </Txt>
        <IconBtn icon={X} label="Close draft planner" size={16} box={32} onPress={onClose} />
      </Row>
      <Txt size={13} color={c.sub}>
        Add the times you can study each day — one window per study block if you like (up to{' '}
        {MOST_WINDOWS}). Blocks go only inside these windows and around anything already on your
        calendar. Times such as 9:20, 920 or 9pm work. SPARK remembers them for next week.
      </Txt>
      <Caption>When can you study?</Caption>
      {days.map((day) => {
        const list = slots[day] ?? [];
        const off = !list.length;
        return (
          <Row key={day} gap={8} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
            <Txt size={13} w={3} style={{ width: mobile ? 56 : 64 }}>
              {label(day)}
            </Txt>
            <Press
              label={off ? `Study on ${label(day)}` : `No study on ${label(day)}`}
              onPress={() => edit(day, off ? [routine] : [])}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 9,
                backgroundColor: off ? c.wash : c.mint,
              }}
            >
              <Txt size={12} w={2} color={off ? c.sub : c.accent}>
                {off ? 'Off' : 'On'}
              </Txt>
            </Press>
            {list.map((slot, i) => (
              <Row key={i} gap={4}>
                {field(
                  slot.from,
                  (text) =>
                    edit(
                      day,
                      list.map((s, j) => (j === i ? { ...s, from: text } : s)),
                    ),
                  `${label(day)} window ${i + 1} start`,
                )}
                <Txt size={12} color={c.sub}>
                  to
                </Txt>
                {field(
                  slot.to,
                  (text) =>
                    edit(
                      day,
                      list.map((s, j) => (j === i ? { ...s, to: text } : s)),
                    ),
                  `${label(day)} window ${i + 1} end`,
                )}
                {list.length > 1 && (
                  <IconBtn
                    icon={X}
                    label={`Remove window ${i + 1} on ${label(day)}`}
                    size={13}
                    box={26}
                    onPress={() =>
                      edit(
                        day,
                        list.filter((_, j) => j !== i),
                      )
                    }
                  />
                )}
              </Row>
            ))}
            {!off && list.length < MOST_WINDOWS && (
              <Btn
                small
                tone="text"
                icon={Plus}
                title="Window"
                label={`Add a window on ${label(day)}`}
                onPress={() => edit(day, [...list, nextWindow(list)])}
              />
            )}
            {days.length > 1 && (
              <IconBtn
                icon={Copy}
                label={`Copy ${label(day)}'s windows to every day`}
                size={14}
                box={28}
                onPress={() => copyEverywhere(day)}
              />
            )}
          </Row>
        );
      })}
      <Caption>What to plan</Caption>
      {goals.map(({ goal, left, weeks, planned, suggested }) => {
        const count = counts[goal.id] ?? 0;
        return (
          <Row key={goal.id} gap={8}>
            <Col flex={1}>
              <Txt size={14} w={2} lines={1}>
                {goal.name}
              </Txt>
              <Txt size={12} color={c.sub}>
                {left} {goal.metric === 'Checks' ? 'checks' : 'actions'} left · {weeks} week
                {weeks === 1 ? '' : 's'}
                {planned ? ` · ${planned} already planned` : ''} · pace says {suggested}
              </Txt>
            </Col>
            <IconBtn
              icon={Minus}
              label={`Fewer blocks for ${goal.name}`}
              size={14}
              box={30}
              disabled={count === 0}
              onPress={() => setCounts((all) => ({ ...all, [goal.id]: Math.max(0, count - 1) }))}
            />
            <Txt size={14} w={3} style={{ width: 22, textAlign: 'center' }}>
              {count}
            </Txt>
            <IconBtn
              icon={Plus}
              label={`More blocks for ${goal.name}`}
              size={14}
              box={30}
              disabled={count >= 14}
              onPress={() => setCounts((all) => ({ ...all, [goal.id]: Math.min(14, count + 1) }))}
            />
          </Row>
        );
      })}
      {!goals.length && (
        <Txt size={13} color={c.sub}>
          No unfinished goals in these dates.
        </Txt>
      )}
      {roadmap.length > 0 && (
        <Press
          label={`${items ? 'Leave out' : 'Include'} ${roadmap.length} roadmap items`}
          onPress={() => setItems((v) => !v)}
        >
          <Row gap={10}>
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                borderWidth: items ? 0 : 1.5,
                borderColor: c.rule,
                backgroundColor: items ? c.accent : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {items && (
                <Txt size={12} w={3} color={c.paper}>
                  ✓
                </Txt>
              )}
            </View>
            <Col flex={1}>
              <Txt size={14} w={2}>
                {roadmap.length} roadmap item{roadmap.length === 1 ? '' : 's'} without a time
              </Txt>
              <Txt size={12} color={c.sub} lines={2}>
                {roadmap
                  .slice(0, 4)
                  .map((r) => r.title)
                  .join(' · ')}
                {roadmap.length > 4 ? ' …' : ''} — items with a day stay on that day.
              </Txt>
            </Col>
          </Row>
        </Press>
      )}
      <Row gap={14} style={{ flexWrap: 'wrap' }}>
        <Col gap={6}>
          <Txt size={12} color={c.sub}>
            Block length
          </Txt>
          <Choices
            options={LENGTHS}
            value={
              whole ? 'Whole window' : ((duration(minutes) as (typeof LENGTHS)[number]) ?? '1h')
            }
            onPick={(value) => setMinutes(lengthMinutes[value])}
          />
        </Col>
        <Col gap={6}>
          <Txt size={12} color={c.sub}>
            Most blocks a day
          </Txt>
          <Choices
            options={['1', '2', '3', '4', '5', '6'] as const}
            value={String(perDay) as '1' | '2' | '3' | '4' | '5' | '6'}
            onPick={(value) => setPerDay(Number(value))}
          />
        </Col>
      </Row>
      <Txt size={12} color={c.sub}>
        {whole
          ? `Whole window: each free window becomes one block of exactly that length (at least ${SHORTEST} min), like a study block you already keep.`
          : `Each block is ${duration(minutes)}, with 10 minutes between blocks.`}
      </Txt>
      {!!error && (
        <Txt size={13} w={2} color={c.red}>
          {error}
        </Txt>
      )}
      <Row gap={10} style={{ flexWrap: 'wrap' }}>
        <Btn
          icon={Sparkles}
          title={total ? `Draft ${total} block${total === 1 ? '' : 's'}` : 'Nothing to draft'}
          disabled={!total || !days.length}
          onPress={draft}
        />
        <Btn tone="text" title="Cancel" onPress={onClose} />
      </Row>
    </Card>
  );
}
