import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Rect, Line as Rule, Text as Label, Polyline, Circle } from 'react-native-svg';
import { MessageCircle, WandSparkles, X, CheckCircle2, Plus } from 'lucide-react-native';
import { Btn, Col, Row, Card, Heading, Line, Press, IconBtn, Txt, styles, useApp } from './ui';
import { clock, currentGoals, draftSlots, shift, shortDay } from './model';
import { goalPace, betterSlot } from './insights';

type Pace = ReturnType<typeof goalPace> & { color: string };
const offsets = Array.from({ length: 36 }, (_, i) => i - 21);
function Trajectory({ data, selected, asOf }: { data: Pace[]; selected: string; asOf: string }) {
  const { c, today } = useApp();
  const [width, resize] = useState(340);
  const left = 68;
  const x = (offset: number) => left + ((width - left - 12) * (offset + 21)) / 35;
  const y = (gap: number) => Math.max(23, Math.min(169, 77 - gap * 2.9));
  const dates = offsets.map((n) => shift(asOf, n));
  return (
    <View
      onLayout={(e) => resize(Math.max(220, Math.floor(e.nativeEvent.layout.width)))}
      style={{ overflow: 'hidden', borderRadius: 10 }}
    >
      <Svg width={width} height={196}>
        {[
          ['On track', 20, y(0), c.mint, c.accent],
          ['Adjust', y(0), y(-15), c.peach, c.amber],
          ['Off track', y(-15), 173, c.rose, c.red],
        ].map(([label, top, bottom, bg, color]) => (
          <React.Fragment key={label}>
            <Rect
              x={0}
              width={width}
              y={Number(top)}
              height={Number(bottom) - Number(top)}
              fill={String(bg)}
              opacity={0.72}
            />
            <Label
              fontFamily="DMSemi"
              x={8}
              y={(Number(top) + Number(bottom)) / 2 + 3}
              fontSize={11}
              fontWeight="600"
              fill={String(color)}
            >
              {label}
            </Label>
          </React.Fragment>
        ))}
        <Rule x1={x(0)} y1={18} x2={x(0)} y2={173} stroke={c.faint} strokeDasharray="4 4" />
        <Label fontFamily="DMRegular" x={x(0)} y={12} fontSize={11} textAnchor="middle" fill={c.sub}>
          {asOf === today ? 'Today' : shortDay(asOf)}
        </Label>
        {(width < 400 ? [-21, -7, 7, 14] : [-21, -14, -7, 0, 7, 14]).map((n) => (
          <Label
            fontFamily="DMRegular"
            key={n}
            x={x(n)}
            y={191}
            fontSize={11}
            textAnchor={n === 14 ? 'end' : 'middle'}
            fill={c.sub}
          >
            {n === 0 ? (asOf === today ? 'Now' : 'As of') : `${n > 0 ? '+' : ''}${n / 7}w`}
          </Label>
        ))}
        {data.map((s) => {
          const points = dates
            .map((d, i) => ({ n: offsets[i], v: s.point(d) }))
            .filter((p) => p.v !== null)
            .map((p) => ({ x: x(p.n), y: y(p.v!), n: p.n }));
          const pointsFor = (future: boolean) =>
            points
              .filter((p) => (future ? p.n >= 0 : p.n <= 0))
              .map((p) => `${p.x},${p.y}`)
              .join(' ');
          const highlight = selected === s.goal.id;
          if (!points.length) return null;
          return (
            <React.Fragment key={s.goal.id}>
              {points.filter((p) => p.n <= 0).length > 1 && (
                <Polyline
                  points={pointsFor(false)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={highlight ? 2.8 : 1.8}
                  strokeLinejoin="round"
                  opacity={highlight ? 1 : 0.7}
                />
              )}
              {s.projectable && (
                <Polyline
                  points={pointsFor(true)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  opacity={0.8}
                />
              )}
              {points
                .filter((p, i) => p.n === 0 || i === 0 || (p.n < 0 && p.n % 4 === 0))
                .map((p) => (
                  <Circle
                    key={p.n}
                    cx={p.x}
                    cy={p.y}
                    r={p.n === 0 ? 5 : 3}
                    stroke={c.paper}
                    strokeWidth={1.4}
                    fill={s.color}
                  />
                ))}
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}
function Advice({ pace, asOf }: { pace: Pace; asOf: string }) {
  const { db, c, open, now, today } = useApp();
  const [chat, ask] = useState(false);
  const [question, reply] = useState('Why this status?');
  const [dismissed, hide] = useState(false);
  const { goal: g, count, daysLeft, total, index, deficit, status } = pace;
  const date = new Date(now);
  const minute = date.getHours() * 60 + date.getMinutes();
  const due = db.sessions.filter((s) => s.goal === g.id && s.question && !s.result && s.due === asOf);
  const next = db.tasks
    .filter(
      (t) =>
        t.goal === g.id &&
        !t.done &&
        t.day <= g.date &&
        (t.day > today || (t.day === today && t.time >= minute)),
    )
    .sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time)[0];
  const draft = useMemo(
    () =>
      draftSlots(
        { ...db, goals: [g] },
        Array.from({ length: 8 }, (_, n) => shift(today, n)),
        today,
        minute,
      )[0],
    [db, g, today, minute],
  );
  const missed = db.tasks.filter(
    (t) => t.goal === g.id && !t.done && t.day < asOf && t.day >= shift(asOf, -7),
  );
  const unit = g.metric === 'Checks' ? 'independent checks' : 'actions';
  const target = Math.max(0, g.target - count);
  const explanation = total
    ? `Day ${index} of ${total}. You have ${count} of ${g.target} ${unit}. An even pace would put you at ${Math.floor((index * g.target) / total)} of ${g.target} by now. The chart compares exact percentages.`
    : 'Set a start date to measure the pace of this goal.';
  const block = next ?? draft;
  const move = next ? betterSlot(db, next, today, minute) : undefined;
  const suggestion =
    count >= g.target
      ? {
          title: 'Target reached',
          body: 'Review what worked and decide whether to set a new milestone.',
          action: 'Review goal',
          edit: () => open({ kind: 'goal', id: g.id }),
        }
      : daysLeft < 0 || !total
        ? {
            title: daysLeft < 0 ? 'Revisit the deadline' : 'Check the start date',
            body: `${target} ${unit} left. Set a window that fits your current priorities.`,
            action: 'Edit goal',
            edit: () => open({ kind: 'goal', id: g.id }),
          }
        : due.length && g.metric === 'Checks'
          ? {
              title: 'Check retention before adding time',
              body: `${due.length} ready today. Try a fresh problem without hints. The timer score does not count toward mastery.`,
              action: 'Test recall',
              edit: () => open({ kind: 'check', id: due[0].id }),
            }
          : move && next
            ? {
                title: `Try ${next.title} at ${clock(move.time)}`,
                body: move.reason,
                action: 'Update block',
                edit: () => open({ kind: 'task', id: next.id, time: move.time }),
              }
            : block
              ? {
                  title: next
                    ? `Protect ${shortDay(next.day)} at ${clock(next.time)}`
                    : `Try ${shortDay(block.day)} at ${clock(block.time)}`,
                  body: `${missed.length ? `${missed.length} unfinished in the past week. ` : deficit ? `${deficit} ${g.metric === 'Actions' ? 'action' : 'check'}${deficit === 1 ? '' : 's'} behind pace. ` : ''}${block.title} · ${block.minutes} min. ${g.metric === 'Checks' ? 'Add a test for the following day.' : 'Choose one finish line for this block.'}`,
                  action: next ? 'Update block' : 'Review block',
                  edit: () =>
                    open(
                      next
                        ? { kind: 'task', id: next.id }
                        : {
                            kind: 'task',
                            goal: g.id,
                            title: block.title,
                            day: block.day,
                            time: block.time,
                            minutes: block.minutes,
                          },
                    ),
                }
              : {
                  title: 'Choose a small block',
                  body: 'No full slot fits in the next week before this deadline. Try a shorter action or review fixed commitments.',
                  action: 'Plan manually',
                  edit: () =>
                    open({ kind: 'task', goal: g.id, title: g.milestone, day: today, minutes: 15 }),
                };
  if (asOf !== today)
    return (
      <Txt size={13} color={c.sub}>
        Pace as of {shortDay(asOf)}. Return to today to plan a next step.
      </Txt>
    );
  if (dismissed)
    return <Btn small tone="text" title="Show recommendation" onPress={() => hide(false)} />;
  const response =
    question === 'Why this status?'
      ? `${status}. ${explanation}`
      : question === 'How much is left?'
        ? `${target} ${unit} remaining. ${daysLeft >= 0 && target ? `Aim for ${Math.ceil((target * Math.min(7, daysLeft + 1)) / (daysLeft + 1))} over the next ${Math.min(7, daysLeft + 1)} days, including today.` : daysLeft < 0 ? 'The review date has passed.' : 'Decide what to do next.'}`
        : `Start with five minutes on “${g.milestone}”. ${g.metric === 'Checks' ? 'Try first without notes, then revisit your mistake tomorrow.' : 'Write down what done means.'} Keep your protected habits.`;
  return (
    <Col gap={11} style={{ padding: 14, borderRadius: 15, backgroundColor: c.wash }}>
      <Row gap={9}>
        <WandSparkles size={18} color={c.accent} />
        <Txt w={3} style={styles.flex}>
          {suggestion.title}
        </Txt>
        <IconBtn icon={X} label="Dismiss recommendation" onPress={() => hide(true)} />
      </Row>
      <Txt size={13} color={c.sub}>
        {suggestion.body}
      </Txt>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Btn small title={suggestion.action} onPress={suggestion.edit} />
        <Btn
          small
          tone="line"
          title={chat ? 'Close coach' : 'Ask coach'}
          icon={MessageCircle}
          onPress={() => ask(!chat)}
        />
      </Row>
      {chat && (
        <>
          <Line />
          <Txt w={2} size={13}>
            Choose a question · local guidance
          </Txt>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {['Why this status?', 'How much is left?', 'Where do I start?'].map((q) => (
              <Btn
                key={q}
                small
                title={q}
                tone={question === q ? 'soft' : 'line'}
                onPress={() => reply(q)}
              />
            ))}
          </Row>
          <Txt size={14}>{response}</Txt>
        </>
      )}
    </Col>
  );
}
export function Coach() {
  const { db, c, day, today, open } = useApp();
  const asOf = day > today ? today : day;
  const [goal, choose] = useState('');
  const [info, explain] = useState(false);
  const data = useMemo(
    () =>
      currentGoals(db).map((g, i) => ({
        ...goalPace(db, g, asOf),
        color: [c.accent, c.violet, c.blue, c.amber, c.red][i % 5],
      })),
    [db, asOf, c],
  );
  if (!data.length)
    return (
      <Card>
        <Heading title="Goal coaching" />
        <Txt color={c.sub}>
          Start with one SPARK goal. Track completed actions or independent learning checks, not just
          hours.
        </Txt>
        <Btn icon={Plus} title="Create first goal" onPress={() => open({ kind: 'goal' })} />
      </Card>
    );
  const selected = data.find((s) => s.goal.id === goal) ?? data[0];
  const { index, total, daysLeft, count, goal: g } = selected;
  const plot = data.length <= 5 ? data : [selected];
  return (
    <Card gap={13}>
      <Row>
        <Txt size={19} w={3} style={styles.flex}>
          Goal coaching
        </Txt>
        <Txt size={13} w={2} color={c.sub}>
          {daysLeft < 0
            ? `${-daysLeft}d overdue`
            : daysLeft === 0
              ? 'Due today'
              : `${daysLeft} days left`}
        </Txt>
      </Row>
      <Row>
        <Col gap={4} flex={1}>
          <Txt size={16} w={3}>
            {g.name}
          </Txt>
          <Txt size={13} color={c.sub}>
            {total ? `Day ${index} of ${total}` : 'Start not reached'} · {count}/{g.target}{' '}
            {g.metric === 'Checks' ? 'independent checks' : 'actions'}
          </Txt>
        </Col>
        {count >= g.target && <CheckCircle2 size={20} color={c.accent} />}
      </Row>
      <Trajectory data={plot} selected={g.id} asOf={asOf} />
      <Row gap={7} style={{ flexWrap: 'wrap' }}>
        {data.map((d) => (
          <Press
            key={d.goal.id}
            label={`Coach ${d.goal.name}`}
            onPress={() => choose(d.goal.id)}
            style={{ maxWidth: '100%' }}
          >
            <Row
              gap={7}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 8,
                borderRadius: 12,
                backgroundColor: d === selected ? c.wash : c.chip,
                borderWidth: 1,
                borderColor: d === selected ? d.color : c.rule,
              }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 5, backgroundColor: d.color }} />
              <Txt lines={1} style={{ flexShrink: 1 }} size={12} w={2}>
                {d.goal.name}
              </Txt>
              <Txt
                size={12}
                w={3}
                color={d.status === 'Off track' ? c.red : d.status === 'Adjust' ? c.amber : c.accent}
              >
                {d.status}
              </Txt>
            </Row>
          </Press>
        ))}
      </Row>
      <Press label="Explain pace" onPress={() => explain(!info)}>
        <Txt size={12} color={c.sub}>
          {plot.some((d) => d.projectable)
            ? 'Solid: recorded · Dashed: if the last 7 days repeat'
            : 'Recorded pace · Not enough data or time to project'}{' '}
          <Txt w={2} size={12} color={c.accent}>
            {info ? 'Less' : 'How it works'}
          </Txt>
        </Txt>
      </Press>
      {info && (
        <Txt size={12} color={c.sub}>
          Actions use their scheduled day, checks their assessment date. On track means at or above an
          even pace. Adjust means up to 15 percentage points behind; further behind is off track. The
          graph caps extreme gaps. Projections need 7 days and results on 2 different dates. They are
          estimates, not promises. Suggestions never change your calendar until you save.
        </Txt>
      )}
      <Advice key={`${g.id}-${asOf}`} pace={selected} asOf={asOf} />
    </Card>
  );
}
