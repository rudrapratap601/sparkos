// Plan → Draft week: tell SPARK when you can study on each day, choose how many blocks each
// goal gets, and it fills only those windows (around everything already planned).
import React, { useEffect, useMemo, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Minus, Plus, Sparkles, X } from 'lucide-react-native';
import { duration, hourMinute, localDate, parseTime, type Task } from './model';
import { goalRequest, goalSuggestions, roadmapRequests, smartDraft, type Window } from './planner';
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
const weekday = (day: string) => localDate(day).getDay();
const label = (day: string) =>
  `${localDate(day).toLocaleDateString('en-US', { weekday: 'short' })} ${Number(day.slice(8))}`;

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
  const [minutes, setMinutes] = useState(prefs?.minutes ?? 60);
  const [perDay, setPerDay] = useState(prefs?.perDay ?? 3);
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
  const roadmap = roadmapRequests(db, dates, today, minutes);
  const requests = [
    ...goals
      .filter((g) => (counts[g.goal.id] ?? 0) > 0)
      .map((g) => goalRequest(g.goal, counts[g.goal.id], minutes)),
    ...(items ? roadmap : []),
  ];
  const total = requests.reduce((n, r) => n + r.count, 0);
  const edit = (day: string, list: Slot[]) => {
    touch(true);
    setError('');
    setSlots((all) => ({ ...all, [day]: list }));
  };
  const draft = () => {
    const windows: Record<string, Window[]> = {};
    for (const day of days) {
      const list: Window[] = [];
      for (const slot of slots[day] ?? []) {
        const from = parseTime(slot.from);
        const to = parseTime(slot.to);
        if (from < 0 || to < 0 || to <= from)
          return setError(`${label(day)}: use HH:MM times, ending after they start.`);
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
      {
        windows,
        perDay,
        gap: 10,
      },
    );
    const remembered = { ...(prefs?.windows ?? {}) };
    for (const day of days) remembered[weekday(day)] = windows[day];
    save({ windows: remembered, minutes, perDay, items });
    if (!result.tasks.length)
      return setError('Nothing fits in these windows. Widen a window or free up a day.');
    onDraft(result.tasks, result.unplaced);
  };
  const field = (value: string, onChange: (text: string) => void, name: string) => (
    <TextInput
      accessibilityLabel={name}
      value={value}
      onChangeText={onChange}
      maxLength={5}
      placeholder="19:00"
      placeholderTextColor={c.faint}
      style={{
        width: 64,
        color: c.ink,
        backgroundColor: c.base,
        borderWidth: 1,
        borderColor: c.rule,
        borderRadius: 9,
        paddingHorizontal: 9,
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
        Set when you can study each day (24-hour times). Blocks go only inside these windows and
        around anything already on your calendar. SPARK remembers them for next week.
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
              <Row key={i} gap={5}>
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
                {i > 0 && (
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
            {!off && list.length < 3 && (
              <Btn
                small
                tone="text"
                icon={Plus}
                title="Window"
                label={`Add a window on ${label(day)}`}
                onPress={() => edit(day, [...list, { from: '', to: '' }])}
              />
            )}
          </Row>
        );
      })}
      {days.length > 1 && (
        <Btn
          small
          tone="line"
          title={`Use ${label(days[0])}'s times every day`}
          onPress={() => {
            touch(true);
            setSlots(
              Object.fromEntries(
                days.map((d) => [d, (slots[days[0]] ?? []).map((s) => ({ ...s }))]),
              ),
            );
          }}
        />
      )}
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
            options={['30 min', '45 min', '1h', '1h 30m'] as const}
            value={duration(minutes) as '30 min' | '45 min' | '1h' | '1h 30m'}
            onPick={(value) =>
              setMinutes(
                value === '30 min' ? 30 : value === '45 min' ? 45 : value === '1h' ? 60 : 90,
              )
            }
          />
        </Col>
        <Col gap={6}>
          <Txt size={12} color={c.sub}>
            Most blocks a day
          </Txt>
          <Choices
            options={['1', '2', '3', '4'] as const}
            value={String(perDay) as '1' | '2' | '3' | '4'}
            onPick={(value) => setPerDay(Number(value))}
          />
        </Col>
      </Row>
      {!!error && (
        <Txt size={13} color={c.red}>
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
