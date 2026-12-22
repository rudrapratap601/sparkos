import { FocusToday } from './flow';
import { ClockQuote, HabitWidget, Recommendations } from './widgets';
import { netFocus, focusStreak } from './insights';
import { Coach } from './coach';
import CalendarBoard from './calendar';
import Roadmap from './roadmap-view';
import { RoadmapRecapCard, RoadmapToday } from './roadmap-zoom';
import { JourneyCard } from './journey-view';
import { useTiming } from './prefs';
import { useState } from 'react';
import { Image, View, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  CirclePlay,
  Clock3,
  Flame,
  Footprints,
  Gauge,
  GraduationCap,
  Leaf,
  ListChecks,
  LockKeyhole,
  NotebookPen,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Route,
  Sparkles,
  Sun,
  Target,
  Timer,
  TrendingUp,
  Wind,
} from 'lucide-react-native';
import {
  agenda,
  clock,
  compareMethods,
  currentGoals,
  currentHabits,
  duration,
  habitUnit,
  habitValue,
  focusTime,
  markFor,
  nextTask,
  pending,
  prettyDay,
  progress,
  shift,
  shortDay,
  week,
  type Habit,
  type Task,
} from './model';
import {
  Ring,
  Display,
  Bar,
  Btn,
  Caption,
  Card,
  Choices,
  Col,
  Heading,
  IconBtn,
  Line,
  openStudyOS,
  Pill,
  Press,
  Row,
  Token,
  Txt,
  styles,
  useApp,
} from './ui';

function Hero() {
  const { db, day, today, open, mode, navigate, c } = useApp();
  const task = nextTask(db, day);
  const { width } = useWindowDimensions();
  const tiny = width < 390;
  const [{ width: panelWidth, height: panelHeight }, setSize] = useState({ width: 600, height: 245 });
  const artWidth = Math.max(panelWidth, panelHeight * 2.4);
  const artHeight = artWidth / 2.4;
  const tight = panelWidth < 500;
  const plan = mode === 'Morning';
  const evening = mode === 'Evening';
  const weekly = mode === 'Weekly';
  const kind = task?.goal ? 'Goal activity' : 'Responsibility';
  const goal = db.goals.find((g) => g.id === task?.goal);
  const count = agenda(db, day).filter((t) => !t.done).length;
  const canStart = task && !db.active && day <= today;
  const focus = () => {
    if (db.active) open({ kind: 'focus' });
    else if (canStart) open({ kind: 'start', id: task.id });
    else navigate('Plan');
  };
  let label = task ? `Up next   ·   ${duration(task.minutes)}` : 'Open time';
  let title = task?.title ?? 'A little breathing room';
  let subtitle =
    task?.step ||
    (task
      ? `${goal?.area ?? kind} · ${clock(task.time)}`
      : 'No open tasks. Add something new, or take a break.');
  let primary = canStart ? 'Start focus' : task ? 'View plan' : 'Add an activity';
  let action = () => (task ? focus() : open({ kind: 'task' }));
  let icon = canStart ? Play : task ? CalendarDays : Plus;
  // Timing in StudyOS: start there, then log the time here when the work is done.
  const { timing } = useTiming();
  const studyos = timing === 'studyos' && !db.active;
  const logsTime = studyos && !!task && task.day <= today && (!!task.goal || !!task.item);
  if (studyos && canStart) {
    primary = 'Open StudyOS';
    action = () => {
      openStudyOS().catch(() => {});
    };
    icon = ArrowUpRight;
  }
  if (plan) {
    label = 'Morning plan';
    title = day > today ? 'Plan ahead' : 'Make today count';
    subtitle = count
      ? `${count} open ${count === 1 ? 'activity' : 'activities'}. First up: ${task?.title}.`
      : 'Pick one meaningful next step for your day.';
    primary = 'Review plan';
    action = () => navigate('Plan');
    icon = CalendarDays;
  } else if (evening) {
    label = 'Evening reflection';
    title = 'Wrap up your day';
    subtitle = 'Notice a small win and choose where to start tomorrow.';
    primary = 'Reflect';
    action = () => open({ kind: 'note' });
    icon = NotebookPen;
  } else if (weekly) {
    label = 'Weekly review';
    title = 'What worked this week?';
    subtitle = 'Compare your study methods and see what you can do independently.';
    primary = 'Review week';
    action = () => navigate('Review');
    icon = TrendingUp;
  } else if (db.active) {
    label = 'Session in progress';
    title = db.active.task.title;
    subtitle = 'Return to your session whenever you’re ready.';
    primary = 'Open timer';
    action = () => open({ kind: 'focus' });
    icon = Timer;
  }
  const simple = plan || evening || weekly || !canStart;
  const completed = agenda(db, day).filter((t) => t.done).length;
  const all = count + completed;
  const percent = all ? Math.round((100 * completed) / all) : 0;
  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
      style={{
        backgroundColor: '#221b17',
        borderRadius: 16,
        overflow: 'hidden',
        minHeight: tight ? 224 : 232,
        boxShadow: '0 10px 22px rgba(47,29,18,.11)',
      }}
    >
      <Image
        source={require('./horizon.png')}
        resizeMode="cover"
        style={{
          position: 'absolute',
          height: artHeight,
          width: artWidth,
          left: (panelWidth - artWidth) * 0.77,
          top: (panelHeight - artHeight) * 0.43,
        }}
      />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="copperShade" x1="0%" y1="50%" x2="100%" y2="50%">
            <Stop offset="0" stopColor="#191513" stopOpacity={0.89} />
            <Stop
              offset={tight ? '.60' : '.43'}
              stopColor="#211814"
              stopOpacity={tight ? 0.69 : 0.52}
            />
            <Stop
              offset={tight ? '.84' : '.78'}
              stopColor="#231811"
              stopOpacity={c.night ? 0.17 : 0.02}
            />
            <Stop offset="1" stopColor="#231811" stopOpacity={c.night ? 0.21 : 0.05} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#copperShade)" />
      </Svg>
      <Col
        gap={tight ? 12 : 14}
        flex={1}
        style={{
          paddingHorizontal: tight ? 21 : 30,
          paddingVertical: tight ? 21 : 25,
          justifyContent: 'space-between',
        }}
      >
        <Row gap={8}>
          <CirclePlay size={14} strokeWidth={1.7} color="#f3b287" />
          <Caption color="#f5b98c">{label}</Caption>
        </Row>
        <Col gap={5} style={{ width: tight ? '77%' : '71%' }}>
          <Display
            size={tight ? 29 : panelWidth > 690 ? 40 : 35}
            color="#fffaf5"
            lines={2}
            style={{
              textShadowColor: 'rgba(25,14,8,.40)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 5,
            }}
          >
            {title}
          </Display>
          <Txt
            size={tight ? 13 : 14}
            color="#f0e0d1"
            lines={2}
            style={{
              maxWidth: tight ? 230 : 380,
              lineHeight: tight ? 18 : 20,
              textShadowColor: 'rgba(25,14,8,.35)',
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 4,
            }}
          >
            {subtitle}
          </Txt>
        </Col>
        {all > 0 && (
          <Row gap={10} style={{ maxWidth: tight ? 192 : 294 }}>
            <View
              style={{ flex: 1, height: 4, borderRadius: 4, backgroundColor: 'rgba(251,234,210,.20)' }}
            >
              <View
                style={{ width: `${percent}%`, backgroundColor: '#f4bd91', height: 4, borderRadius: 5 }}
              />
            </View>
            <Txt color="#f3e4d5" w={2} size={11}>
              {completed}/{all} done
            </Txt>
          </Row>
        )}
        <Row gap={tiny ? 7 : 10} style={{ flexWrap: 'wrap' }}>
          <Btn
            title={primary}
            tone="white"
            small
            icon={icon}
            fill={icon === Play}
            onPress={action}
            style={{ paddingHorizontal: tight ? 12 : 17, minHeight: 39 }}
          />
          {simple ? (
            <Btn
              title={plan ? 'Busy day' : weekly || evening ? 'View plan' : 'Review'}
              tone="glass"
              small
              onPress={() =>
                plan ? open({ kind: 'busy' }) : navigate(weekly || evening ? 'Plan' : 'Review')
              }
              style={{ paddingHorizontal: tight ? 11 : 16, minHeight: 39 }}
            />
          ) : logsTime && task ? (
            <Btn
              title="Log time"
              label={`Log time for ${task.title}`}
              icon={tiny ? undefined : Clock3}
              tone="glass"
              small
              onPress={() => open({ kind: 'done', id: task.id })}
              style={{ paddingHorizontal: tight ? 11 : 16, minHeight: 39 }}
            />
          ) : (
            <Btn
              title="Log session"
              label="Log a study session"
              icon={tiny ? undefined : NotebookPen}
              tone="glass"
              small
              onPress={() => open({ kind: 'log', id: task?.id })}
              style={{ paddingHorizontal: tight ? 11 : 16, minHeight: 39 }}
            />
          )}
        </Row>
      </Col>
    </View>
  );
}

function Stats() {
  const { db, day, c, navigate } = useApp();
  const list = agenda(db, day);
  const goals = list.filter((t) => !!t.goal);
  const chores = list.filter((t) => !t.goal);
  const done = goals.filter((t) => t.done).length;
  const focus = db.sessions
    .filter((r) => r.date === day)
    .reduce((sum, r) => sum + netFocus(r.ms, r.focus), 0);
  return (
    <Card gap={16}>
      <Heading title="Daily progress">
        <IconBtn
          icon={ArrowUpRight}
          label="Review progress"
          size={17}
          box={28}
          onPress={() => navigate('Review')}
        />
      </Heading>
      <Row gap={20}>
        <Ring
          size={98}
          fraction={goals.length ? done / goals.length : 0}
          title={goals.length ? `${done}/${goals.length}` : '–'}
          caption="Goal tasks"
        />
        <Col gap={11} flex={1}>
          <Row gap={10}>
            <Token icon={Timer} size={34} />
            <Col flex={1}>
              <Txt w={3} size={16}>
                {focusTime(focus)}
              </Txt>
              <Txt color={c.sub} size={12}>
                Focus time
              </Txt>
            </Col>
          </Row>
          <Row gap={10}>
            <Token icon={ListChecks} bg={c.sky} color={c.blue} size={34} />
            <Col flex={1}>
              <Txt w={3} size={16}>
                {chores.length ? `${chores.filter((t) => t.done).length}/${chores.length}` : '–'}
              </Txt>
              <Txt color={c.sub} size={12}>
                Responsibilities
              </Txt>
            </Col>
          </Row>
        </Col>
      </Row>
    </Card>
  );
}

function TaskRow({ task, last }: { task: Task; last: boolean }) {
  const { db, open, c, change, today, notify, tab } = useApp();
  const { timing } = useTiming();
  // Timing in StudyOS: finishing goal work asks how long it took instead of running a timer.
  const asksTime = timing === 'studyos' && (!!task.goal || !!task.item);
  const { width } = useWindowDimensions();
  const small = width < 570 || (width >= 1260 && width < 1430 && tab === 'Today');
  const goal = db.goals.find((g) => g.id === task.goal);
  const color = goal ? c.accent : c.blue;
  const locked = db.active?.task.id === task.id;
  const toggle = () => {
    if (locked) {
      open({ kind: 'focus' });
      return;
    }
    if (task.day > today) {
      notify('Switch to today to record completed work.');
      return;
    }
    if (asksTime && !task.done) {
      open({ kind: 'done', id: task.id });
      return;
    }
    change((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t)),
    }));
    notify(
      task.done
        ? 'Activity reopened'
        : goal
          ? 'Goal action done · outcome tracked separately'
          : 'Responsibility completed',
    );
  };
  return (
    <Row
      gap={small ? 9 : 14}
      style={{ borderBottomWidth: last ? 0 : 1, borderColor: c.rule, paddingVertical: small ? 11 : 12 }}
    >
      <Press
        label={task.done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onPress={toggle}
        style={[styles.center, { width: 26, height: 36 }]}
      >
        <View
          style={[
            styles.center,
            {
              width: 21,
              height: 21,
              borderRadius: 13,
              borderWidth: task.done ? 0 : 1.6,
              borderColor: c.faint,
              backgroundColor: task.done ? color : undefined,
            },
          ]}
        >
          {task.done && <Check size={14} strokeWidth={3} color={c.paper} />}
        </View>
      </Press>
      {!small && (
        <Txt size={13} color={c.sub} w={1} style={{ width: 72, fontVariant: ['tabular-nums'] }}>
          {clock(task.time)}
        </Txt>
      )}
      <Press
        label={`Edit ${task.title}`}
        onPress={() => (locked ? open({ kind: 'focus' }) : open({ kind: 'task', id: task.id }))}
        style={styles.flex}
      >
        <Col gap={4}>
          <Txt
            size={small ? 14 : 15}
            w={2}
            color={task.done ? c.sub : c.ink}
            style={{ textDecorationLine: task.done ? 'line-through' : 'none' }}
            lines={2}
          >
            {task.title}
          </Txt>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            {small && (
              <Txt size={12} color={c.sub}>
                {clock(task.time)} ·
              </Txt>
            )}
            <View style={{ width: 6, height: 6, borderRadius: 5, backgroundColor: color }} />
            <Txt size={12} color={color} w={2}>
              {goal ? 'Goal' : 'Responsibility'}
            </Txt>
            <Txt size={12} color={c.sub}>
              · {duration(task.minutes)}
            </Txt>
            {task.fixed && <LockKeyhole size={12} color={c.faint} />}
          </Row>
        </Col>
      </Press>
      {asksTime && !task.done && task.day <= today ? (
        <IconBtn
          label={`Log time for ${task.title}`}
          icon={Clock3}
          color={c.accent}
          bg={c.mint}
          box={36}
          size={16}
          onPress={() => open({ kind: 'done', id: task.id })}
        />
      ) : task.goal && !task.done && task.day <= today ? (
        <IconBtn
          label={`Focus on ${task.title}`}
          icon={Play}
          color={c.accent}
          bg={c.mint}
          box={36}
          size={16}
          onPress={() => (db.active ? open({ kind: 'focus' }) : open({ kind: 'start', id: task.id }))}
        />
      ) : (
        <IconBtn
          label={`Details for ${task.title}`}
          icon={ChevronRight}
          size={17}
          box={35}
          onPress={() => open({ kind: 'task', id: task.id })}
        />
      )}
    </Row>
  );
}

function Agenda({ full = false }: { full?: boolean }) {
  const { day, today, db, c, navigate, open } = useApp();
  const [filter, pick] = useState('All');
  const list = agenda(db, day).filter(
    (t) => filter === 'All' || (filter === 'Goals' ? !!t.goal : !t.goal),
  );
  return (
    <Card gap={10} style={{ paddingBottom: 12 }}>
      <Heading title={full ? 'Schedule' : day === today ? 'Today’s schedule' : 'Daily plan'}>
        {full ? (
          <IconBtn
            label="Add scheduled activity"
            icon={Plus}
            onPress={() => open({ kind: 'task' })}
            bg={c.mint}
            color={c.accent}
          />
        ) : (
          <Btn
            title="View plan"
            tone="text"
            icon={ArrowUpRight}
            small
            onPress={() => navigate('Plan')}
          />
        )}
      </Heading>
      {full && <Choices options={['All', 'Goals', 'Responsibilities']} value={filter} onPick={pick} />}
      {db.busy[day] && <Pill icon={Gauge}>Busy day · minimums protected</Pill>}
      <Col>
        {list.length === 0 ? (
          <Col gap={12} style={{ paddingVertical: 22, alignItems: 'flex-start' }}>
            <Txt color={c.sub}>Nothing planned here yet.</Txt>
            <Btn
              small
              title="Add activity"
              icon={Plus}
              tone="soft"
              onPress={() =>
                open({ kind: 'task', goal: filter === 'Responsibilities' ? '' : undefined })
              }
            />
          </Col>
        ) : (
          list.map((task, i) => <TaskRow task={task} last={i === list.length - 1} key={task.id} />)
        )}
      </Col>
    </Card>
  );
}

function habitStyle(h: Habit, c: ReturnType<typeof useApp>['c']) {
  if (h.icon === 'Walk') return [Footprints, c.mint, c.accent] as const;
  if (h.icon === 'Read') return [BookOpen, c.peach, c.amber] as const;
  if (h.icon === 'Breathe') return [Wind, c.lilac, c.violet] as const;
  return [Leaf, c.sky, c.blue] as const;
}
function LearningCard() {
  const { db, day, open, c, setDay, navigate } = useApp();
  const due = pending(db, day);
  const next = db.sessions
    .filter((s) => s.question && !s.result && s.due > day)
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  const available = due.length > 0;
  return (
    <Card
      gap={12}
      style={{
        backgroundColor: c.night ? c.glass : 'rgba(255,249,238,0.74)',
        borderColor: c.night ? c.edge : 'rgba(232,214,184,0.72)',
      }}
    >
      <Row>
        <GraduationCap size={20} color={c.amber} />
        <Txt w={3} size={16} style={styles.flex}>
          Learning check
        </Txt>
        {available && (
          <Pill bg={c.peach} color={c.amber}>
            {due.length} ready
          </Pill>
        )}
      </Row>
      <Txt size={14} color={c.sub}>
        {available
          ? `${due[0].title} — try a new problem without hints.`
          : next
            ? `Your next independent check is due ${shortDay(next.due)}.`
            : 'No open checks. Add a question when you finish a focus session.'}
      </Txt>
      {(available || next) && (
        <Press
          label={available ? 'Take check' : 'Preview next check'}
          onPress={() => {
            if (available) open({ kind: 'check', id: due[0].id });
            else {
              setDay(next.due);
              navigate('Review');
            }
          }}
        >
          <Row gap={7}>
            <Txt w={3} color={c.amber}>
              {available ? 'Test yourself' : 'Preview next check'}
            </Txt>
            <ArrowRight size={16} color={c.amber} />
          </Row>
        </Press>
      )}
    </Card>
  );
}
function Reflection() {
  const { db, day, c, open } = useApp();
  return (
    <Card gap={11}>
      <Heading title="Reflection">
        <LockKeyhole size={17} color={c.faint} />
      </Heading>
      <Txt color={c.sub}>
        {db.shared?.[day]
          ? db.reflections[day]
            ? 'Private and synced notes saved separately.'
            : 'One note selected for sync.'
          : db.reflections[day]
            ? 'Saved on this device only.'
            : 'What helped today? Keep a private note for yourself.'}
      </Txt>
      <Btn
        title={db.reflections[day] || db.shared?.[day] ? 'View reflection' : 'Write a reflection'}
        icon={NotebookPen}
        tone="line"
        onPress={() => open({ kind: 'note' })}
      />
    </Card>
  );
}
function WeekCard() {
  const { c, day, db, navigate, mobile } = useApp();
  const { timing } = useTiming();
  const days = week(day);
  const sessions = db.sessions.filter((row) => days.includes(row.date) && row.ms > 0);
  const total = days.map((d) =>
    sessions.filter((row) => row.date === d).reduce((n, row) => n + netFocus(row.ms, row.focus), 0),
  );
  const sum = total.reduce((n, x) => n + x, 0);
  const high = Math.max(...total, 1);
  const checks = db.sessions.filter(
    (r) => r.result === 'Independent' && r.checkedOn && days.includes(r.checkedOn),
  ).length;
  const activeDays = total.filter((n) => n > 0).length;
  const streak = focusStreak(db, day);
  return (
    <Card gap={12} style={{ paddingVertical: 18 }}>
      <Row style={[styles.between, { flexWrap: 'wrap' }]}>
        <Caption>Focus time · Last 7 days</Caption>
        <Press label="Review weekly focus" onPress={() => navigate('Review')}>
          <Row gap={6}>
            <Txt size={12} color={c.sub} w={1}>
              {shortDay(days[0])} – {shortDay(day)}
            </Txt>
            <ArrowUpRight size={13} color={c.sub} />
          </Row>
        </Press>
      </Row>
      <Row gap={12} style={[styles.between, { flexWrap: 'wrap' }]}>
        <Display size={mobile ? 36 : 43} lines={1}>
          {sum ? focusTime(sum) : '0m'}
        </Display>
        <Row gap={6} style={{ flexShrink: 1, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Pill bg={c.wash} color={c.ink} icon={Timer}>
            {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}
          </Pill>
          {!mobile && (
            <Pill bg={c.wash} color={c.ink} icon={CircleCheck}>
              {checks} independent
            </Pill>
          )}
          {!mobile && (
            <Pill bg={c.wash} color={c.ink} icon={Flame}>
              {streak}d streak
            </Pill>
          )}
        </Row>
        <Row gap={5} style={{ alignItems: 'flex-end', height: 38 }}>
          {total.map((n, i) => (
            <View
              key={i}
              style={{
                backgroundColor: !n ? c.rule : i === 6 ? c.rust : c.accent,
                opacity: i === 6 ? 1 : 0.55,
                width: mobile ? 6 : 9,
                borderRadius: 3,
                height: Math.max(4, Math.round((36 * n) / high)),
              }}
            />
          ))}
        </Row>
      </Row>
      <Txt color={c.sub} size={13}>
        {sessions.length
          ? `Focused on ${activeDays} of 7 days. ${checks ? `${checks} follow-up${checks === 1 ? '' : 's'} solved without help.` : 'Try a fresh problem tomorrow to check recall.'}`
          : timing === 'studyos'
            ? 'Tick an activity when you finish it and log its time to see your week take shape.'
            : 'Start a focus session to see how your week is taking shape.'}
      </Txt>
    </Card>
  );
}
function Brief() {
  const { db, c, open, navigate, day, today } = useApp();
  const list = agenda(db, day);
  const actions = list.filter((t) => t.goal);
  const duties = list.filter((t) => !t.goal);
  const done = list.filter((t) => t.done).length;
  const planned = list.reduce((n, t) => n + t.minutes, 0);
  return (
    <Card flex={1} gap={16} style={{ minWidth: 273, padding: 21 }}>
      <Col gap={10}>
        <Row>
          <Col flex={1} gap={2}>
            <Txt size={18} w={3}>
              {day === today ? 'Today' : shortDay(day)}
            </Txt>
            <Txt color={c.sub} size={12}>
              {done} of {list.length} done · {duration(planned)} planned
            </Txt>
          </Col>
          <IconBtn
            icon={ArrowUpRight}
            label="Open daily schedule"
            box={30}
            size={16}
            bg={c.wash}
            onPress={() => navigate('Plan')}
          />
        </Row>
        <Bar fraction={list.length ? done / list.length : 0} height={5} />
        {!!list.length && (
          <Row gap={14} style={{ flexWrap: 'wrap' }}>
            <Row gap={5}>
              <View style={{ height: 6, width: 6, borderRadius: 4, backgroundColor: c.accent }} />
              <Txt size={12} color={c.sub}>
                {actions.filter((t) => t.done).length}/{actions.length} goal tasks
              </Txt>
            </Row>
            <Row gap={5}>
              <View style={{ height: 6, width: 6, borderRadius: 4, backgroundColor: c.blue }} />
              <Txt size={12} color={c.sub}>
                {duties.filter((t) => t.done).length}/{duties.length} duties
              </Txt>
            </Row>
          </Row>
        )}
      </Col>
      <Recommendations limit={3} />
      <Btn
        label="Add a task to this day"
        title="Add task"
        tone="line"
        icon={Plus}
        small
        onPress={() => open({ kind: 'task' })}
        style={{ borderStyle: 'dashed', borderColor: c.faint, minHeight: 37 }}
      />
    </Card>
  );
}

function InProgress() {
  const { day, db, c, navigate, open } = useApp();
  const current = currentGoals(db)
    .map((goal) => ({ goal, value: progress(db, goal, day) }))
    .filter(({ goal, value }) => value < goal.target)
    .sort((a, b) => a.goal.date.localeCompare(b.goal.date));
  return (
    <Col
      gap={13}
      style={{
        overflow: 'hidden',
        backgroundColor: c.night ? '#23392f' : '#345445',
        borderRadius: 15,
        padding: 18,
        minHeight: 263,
      }}
    >
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="sagePanel" x1="55%" y1="0%" x2="15%" y2="100%">
            <Stop offset="0" stopColor="#91aa95" stopOpacity={c.night ? 0.29 : 0.49} />
            <Stop offset="1" stopColor="#183f33" stopOpacity={0.16} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sagePanel)" />
      </Svg>
      <Row gap={6}>
        <Col flex={1} gap={2}>
          <Txt color="#fffdf8" size={17} w={3}>
            In progress
          </Txt>
          <Txt color="#e4eee6" size={12}>
            Pick up where you left off
          </Txt>
        </Col>
        <IconBtn
          label="View all goals"
          icon={ArrowUpRight}
          onPress={() => navigate('Goals')}
          size={16}
          box={29}
          color="white"
          bg="rgba(255,255,255,.15)"
        />
      </Row>
      {current.length === 0 && (
        <Col gap={20} style={{ paddingTop: 12 }}>
          <Txt size={14} color="white">
            {currentGoals(db).length
              ? 'Your targets are complete. Choose a new challenge.'
              : 'Give your next block a reason.'}
          </Txt>
          <Btn
            title="New SPARK goal"
            small
            tone="white"
            icon={Plus}
            onPress={() => open({ kind: 'goal' })}
          />
        </Col>
      )}
      {current.slice(0, 3).map(({ goal: g, value }) => {
        const upcoming = db.tasks
          .filter((t) => !t.done && t.goal === g.id && t.day >= day)
          .sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time)[0];
        return (
          <Press
            label={`Continue ${g.name}`}
            key={g.id}
            hover="rgba(255,255,255,.16)"
            style={{
              padding: 12,
              borderRadius: 11,
              backgroundColor: 'rgba(255,255,255,.088)',
              borderColor: 'rgba(245,246,233,.25)',
              borderWidth: 1,
            }}
            onPress={() =>
              open(
                upcoming
                  ? { kind: 'task', id: upcoming.id }
                  : { kind: 'task', goal: g.id, title: g.milestone },
              )
            }
          >
            <Col gap={8}>
              <Txt color="#fffefa" w={3} size={14} lines={2}>
                {g.name}
              </Txt>
              <Txt color="#ebf0e9" size={12} lines={2}>
                Next · {upcoming?.title || g.milestone}
              </Txt>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                <Txt
                  w={2}
                  size={11}
                  color="#233d33"
                  style={{
                    backgroundColor: '#edf2e9',
                    paddingHorizontal: 7,
                    paddingVertical: 3,
                    borderRadius: 8,
                  }}
                >
                  {value}/{g.target} {g.metric === 'Checks' ? 'checks' : 'actions'}
                </Txt>
                <Txt
                  size={11}
                  w={2}
                  color="white"
                  style={{
                    backgroundColor: 'rgba(20,26,20,.85)',
                    paddingHorizontal: 6,
                    paddingVertical: 3,
                    borderRadius: 7,
                  }}
                >
                  {Math.round((value / g.target) * 100)}%
                </Txt>
                <Txt color="#f1f4ee" size={11} style={{ flexGrow: 1, textAlign: 'right' }}>
                  {shortDay(g.date)}
                </Txt>
              </Row>
            </Col>
          </Press>
        );
      })}
      {current.length > 3 && (
        <Press label="All active goals" onPress={() => navigate('Goals')}>
          <Txt size={13} w={2} color="white">
            See {current.length - 3} more →
          </Txt>
        </Press>
      )}
    </Col>
  );
}
function Today() {
  const { split, mode, wide } = useApp();
  const evening = mode === 'Evening';
  const weekly = mode === 'Weekly';
  if (!split)
    return (
      <Col gap={16}>
        <Hero />
        {evening && <Reflection />}
        {weekly && <Experiment />}
        <Brief />
        <RoadmapToday />
        <HabitWidget />
        <ClockQuote />
        <WeekCard />
        <Agenda />
        <InProgress />
        <FocusToday />
        {!evening && <Reflection />}
      </Col>
    );
  return (
    <Col gap={20}>
      <Row gap={20} style={{ alignItems: 'stretch' }}>
        <Col flex={2.05} gap={20}>
          <Hero />
          <WeekCard />
          {wide ? (
            <Row gap={20} style={{ alignItems: 'stretch' }}>
              <Col flex={1.62}>
                <Agenda />
              </Col>
              <Col flex={1}>
                <InProgress />
              </Col>
            </Row>
          ) : (
            <>
              <Agenda />
              <InProgress />
            </>
          )}
          {weekly && <Experiment />}
          <Reflection />
        </Col>
        <Col flex={1} gap={20} style={{ minWidth: 273 }}>
          <Brief />
          <RoadmapToday />
          <ClockQuote />
          <HabitWidget />
          <FocusToday />
        </Col>
      </Row>
    </Col>
  );
}
function AgendaView() {
  const { c, day, db, setDay, open, split, mobile } = useApp();
  return (
    <Col gap={18}>
      <Card gap={14}>
        <Heading title={prettyDay(day, { month: 'long', year: 'numeric' })} />
        <Row gap={4}>
          {week(shift(day, 3)).map((d) => {
            const on = d === day;
            return (
              <Press
                key={d}
                label={prettyDay(d)}
                style={{
                  flex: 1,
                  borderRadius: 14,
                  alignItems: 'center',
                  paddingVertical: 12,
                  backgroundColor: on ? c.solid : c.wash,
                  gap: 4,
                }}
                onPress={() => setDay(d)}
              >
                <Txt color={on ? c.onSolid : c.sub} w={1} size={12}>
                  {prettyDay(d, { weekday: mobile ? 'narrow' : 'short' })}
                </Txt>
                <Txt size={18} w={3} color={on ? c.onSolid : c.ink}>
                  {Number(d.slice(-2))}
                </Txt>
                <View
                  style={{
                    backgroundColor: agenda(db, d).length ? (on ? c.onSolid : c.accent) : 'transparent',
                    width: 5,
                    height: 5,
                    borderRadius: 8,
                  }}
                />
              </Press>
            );
          })}
        </Row>
      </Card>
      <View style={{ flexDirection: split ? 'row' : 'column', alignItems: 'stretch', gap: 18 }}>
        <Col flex={split ? 1.75 : undefined}>
          <Agenda full />
        </Col>
        <Col gap={18} flex={split ? 1 : undefined}>
          <Card>
            <Heading title="Your routine">
              <IconBtn label="Edit routine" icon={Pencil} onPress={() => open({ kind: 'settings' })} />
            </Heading>
            <Row>
              <Sun color={c.amber} size={18} />
              <Txt w={2}>
                {clock(db.wake)} – {clock(db.bed)}
              </Txt>
            </Row>
            <Txt color={c.sub}>
              Your daily window, not a quota. Keep space for breaks and fixed commitments.
            </Txt>
            <Line />
            <Heading title="Protected habits" />
            {currentHabits(db)
              .filter((h) => h.minimum > 0)
              .map((h) => (
                <Row key={h.id}>
                  <Txt style={styles.flex}>{h.name}</Txt>
                  <Txt w={2} color={c.accent}>
                    {h.minimum} {h.unit}
                  </Txt>
                </Row>
              ))}
            <Btn
              title="Preview busy day"
              tone="soft"
              icon={Gauge}
              onPress={() => open({ kind: 'busy' })}
            />
          </Card>
          <Reflection />
        </Col>
      </View>
    </Col>
  );
}
function Archived({ count, what }: { count: number; what: 'goal' | 'habit' }) {
  const { c, open } = useApp();
  if (!count) return null;
  return (
    <Press label={`Show archived ${what}s`} onPress={() => open({ kind: 'journey' })}>
      <Txt size={13} color={c.sub}>
        {count} {what}
        {count === 1 ? '' : 's'} archived with closed chapters · see Journey
      </Txt>
    </Press>
  );
}
function Goals() {
  const { db, c, day, open, split } = useApp();
  const goals = currentGoals(db);
  return (
    <Col gap={18}>
      <Coach />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: '2%', rowGap: 18 }}>
        {goals.map((g) => {
          const count = progress(db, g, day);
          const next = db.tasks
            .filter((t) => t.goal === g.id && !t.done && t.day >= day)
            .sort((a, b) => a.day.localeCompare(b.day) || a.time - b.time)[0];
          return (
            <Card key={g.id} gap={18} style={{ width: split ? '49%' : '100%' }}>
              <Row style={styles.between}>
                <Pill icon={Target}>{g.area}</Pill>
                <IconBtn
                  icon={Pencil}
                  label={`Edit goal ${g.name}`}
                  onPress={() => open({ kind: 'goal', id: g.id })}
                />
              </Row>
              <Col gap={6}>
                <Txt size={22} w={3}>
                  {g.name}
                </Txt>
                <Txt color={c.sub}>{g.positive}</Txt>
              </Col>
              <Col gap={8}>
                <Row style={styles.between}>
                  <Txt w={3}>
                    {count} / {g.target} {g.metric === 'Checks' ? 'independent checks' : 'actions'}
                  </Txt>
                  <Txt color={c.sub} size={13}>
                    {shortDay(g.date)}
                  </Txt>
                </Row>
                <Bar fraction={count / g.target} />
              </Col>
              <Col gap={6}>
                <Caption>Why it matters</Caption>
                <Txt>{g.why}</Txt>
              </Col>
              <Col gap={6}>
                <Caption>Milestone</Caption>
                <Txt>{g.milestone}</Txt>
              </Col>
              <View style={{ flex: 1 }} />
              <Line />
              {next && (
                <Press
                  label={`View action ${next.title}`}
                  onPress={() => open({ kind: 'task', id: next.id })}
                >
                  <Row>
                    <Token icon={Route} />
                    <Col flex={1}>
                      <Txt size={12} color={c.sub}>
                        Next action · {shortDay(next.day)}
                      </Txt>
                      <Txt w={2}>{next.title}</Txt>
                    </Col>
                    <ChevronRight size={18} color={c.faint} />
                  </Row>
                </Press>
              )}
              <Btn
                title="Add action"
                label={`Add action for ${g.name}`}
                tone="soft"
                icon={Plus}
                onPress={() => open({ kind: 'task', goal: g.id })}
              />
            </Card>
          );
        })}
      </View>
      <Archived count={db.goals.length - goals.length} what="goal" />
    </Col>
  );
}
function Tracker() {
  const { db, c, day, open } = useApp();
  return (
    <Col gap={16}>
      {currentHabits(db).map((h) => {
        const [Icon, bg, color] = habitStyle(h, c);
        const m = markFor(db, h, day);
        return (
          <Card key={h.id} gap={15}>
            <Row>
              <Token icon={Icon} bg={bg} color={color} size={42} />
              <Col flex={1}>
                <Txt size={17} w={3}>
                  {h.name}
                </Txt>
                <Txt size={13} color={c.sub}>
                  {m.logged ? habitValue(m.amount, m.unit, m.usual) : 'Not logged'} /{' '}
                  {habitValue(m.target, m.unit, m.usual)} {habitUnit(m.unit, m.usual)}
                  {m.full
                    ? ' · Usual target met'
                    : m.minimum && m.met
                      ? ' · Minimum met'
                      : m.minimum
                        ? ' · Busy day'
                        : ''}
                </Txt>
              </Col>
              <IconBtn
                label={`Edit ${h.name}`}
                icon={Pencil}
                size={16}
                box={32}
                onPress={() => open({ kind: 'habit', id: h.id })}
              />
              <Btn
                label={`Log ${h.name}`}
                title="Log"
                small
                icon={Plus}
                tone="soft"
                onPress={() => open({ kind: 'mark', id: h.id })}
              />
            </Row>
            <Bar fraction={m.amount / m.target} height={6} color={color} />
            <Row gap={5}>
              {week(day).map((d) => {
                const record = markFor(db, h, d);
                return (
                  <Press
                    key={d}
                    label={`${h.name}, ${shortDay(d)}`}
                    onPress={() => open({ kind: 'mark', id: h.id, day: d })}
                    style={{
                      flex: 1,
                      gap: 4,
                      paddingVertical: 10,
                      backgroundColor: record.met ? bg : c.wash,
                      borderRadius: 12,
                      alignItems: 'center',
                    }}
                  >
                    <Txt size={11} color={c.sub} w={1}>
                      {shortDay(d).split(' ').pop()}
                    </Txt>
                    <Txt w={3} size={13} color={record.met ? color : c.sub} lines={1}>
                      {record.logged ? habitValue(record.amount, record.unit, record.usual) : '–'}
                    </Txt>
                  </Press>
                );
              })}
            </Row>
          </Card>
        );
      })}
      <Txt color={c.sub} size={13}>
        Last seven days · select a date to update its log. A dash means not recorded, not zero.
      </Txt>
      <Archived count={db.habits.length - currentHabits(db).length} what="habit" />
      <Btn
        tone="line"
        title="Import habit history"
        label="Import habit history from a CSV"
        onPress={() => open({ kind: 'import' })}
      />
    </Col>
  );
}
function Experiment() {
  const { c, day, db } = useApp();
  return (
    <Card gap={17}>
      <Heading title="Learning effectiveness">
        <Token icon={GraduationCap} size={36} />
      </Heading>
      <Txt color={c.sub}>Fresh problems solved without help the next day · last 7 days</Txt>
      {(['Problem first', 'Explanation first'] as const).map((method) => {
        const values = compareMethods(db, day, method);
        return (
          <Col key={method} gap={8}>
            <Row style={styles.between}>
              <Txt w={2}>{method}</Txt>
              <Txt w={3}>
                {values.valid ? `${values.independent} of ${values.valid}` : 'No results'}
              </Txt>
            </Row>
            <Bar
              fraction={values.valid ? values.independent / values.valid : 0}
              color={method === 'Problem first' ? c.accent : c.violet}
            />
            {!!values.other && (
              <Txt size={12} color={c.sub}>
                {values.other} missed, late or pending · not scored
              </Txt>
            )}
          </Col>
        );
      })}
      <Row style={{ backgroundColor: c.wash, padding: 13, borderRadius: 14, alignItems: 'flex-start' }}>
        <Sparkles size={17} color={c.accent} />
        <Txt color={c.sub} size={13} style={styles.flex}>
          Compare similar topics and time limits. These are practice counts, not proof that one method
          is better.
        </Txt>
      </Row>
    </Card>
  );
}
function Review() {
  const { db, c, day, split, open } = useApp();
  const days = week(day);
  const total = days.map((d) =>
    db.sessions.filter((s) => s.date === d).reduce((sum, s) => sum + netFocus(s.ms, s.focus), 0),
  );
  const high = Math.max(...total, 1);
  const checks = db.sessions.filter((s) => s.question && days.includes(s.due));
  return (
    <View style={{ flexDirection: split ? 'row' : 'column', gap: 18 }}>
      <Col flex={split ? 1.4 : undefined} gap={18}>
        <Card>
          <Heading title="Focus time">
            <Txt color={c.sub} size={13}>
              {shortDay(days[0])} – {shortDay(day)}
            </Txt>
          </Heading>
          <Txt w={4} size={30}>
            {focusTime(total.reduce((a, b) => a + b, 0))}
          </Txt>
          <Row gap={9} style={{ alignItems: 'flex-end' }}>
            {days.map((d, i) => (
              <Col key={d} flex={1} gap={7} style={{ alignItems: 'center' }}>
                <Txt size={11} color={c.sub}>
                  {Math.round(total[i] / 60000)}m
                </Txt>
                <View
                  style={{
                    height: Math.max((total[i] / high) * 100, 5),
                    backgroundColor:
                      total[i] === 0 ? c.wash : i === 6 ? c.accent : c.night ? '#628975' : '#95ae9b',
                    borderRadius: 7,
                    width: '70%',
                  }}
                />
                <Txt size={12} color={c.sub}>
                  {prettyDay(d, { weekday: 'short' })}
                </Txt>
              </Col>
            ))}
          </Row>
        </Card>
        <Card>
          <Recommendations full />
        </Card>
        <Coach />
        <Experiment />
        <Card>
          <Heading title="Independent checks" />
          {checks.length === 0 && <Txt color={c.sub}>No checks due in this period.</Txt>}
          {checks
            .slice()
            .reverse()
            .map((r) => (
              <Press
                key={r.id}
                label={`Review check ${r.id}`}
                onPress={() => open({ kind: 'check', id: r.id })}
              >
                <Row>
                  <Token
                    icon={r.result === 'Independent' ? CircleCheck : RefreshCw}
                    bg={r.result === 'Independent' ? c.mint : c.wash}
                    size={36}
                  />
                  <Col flex={1}>
                    <Txt w={2}>{r.title}</Txt>
                    <Txt color={c.sub} size={12}>
                      {shortDay(r.due)} · {r.method}
                    </Txt>
                  </Col>
                  <Txt size={12} w={2} color={c.accent}>
                    {r.result ?? 'Take check'}
                  </Txt>
                  <ChevronRight color={c.faint} size={14} />
                </Row>
              </Press>
            ))}
        </Card>
      </Col>
      <Col flex={split ? 1 : undefined} gap={18} style={{ minWidth: split ? 306 : undefined }}>
        <FocusToday />
        <LearningCard />
        <Stats />
        <RoadmapRecapCard />
        <JourneyCard />
        <Reflection />
        <Card>
          <Heading title="Session log" />
          {!db.sessions.some((r) => r.date === day) && (
            <Txt color={c.sub}>No focus sessions recorded for this day.</Txt>
          )}
          {db.sessions
            .filter((r) => r.date === day)
            .map((r) => (
              <Col key={r.id} gap={4}>
                <Txt w={2}>{r.title}</Txt>
                <Txt size={13} color={c.sub}>
                  {focusTime(netFocus(r.ms, r.focus))} · {r.method}
                </Txt>
                {r.question !== '' && (
                  <Txt size={12} color={c.accent}>
                    Check due {shortDay(r.due)}
                  </Txt>
                )}
              </Col>
            ))}
        </Card>
      </Col>
    </View>
  );
}
export default function Screens() {
  const { tab } = useApp();
  if (tab === 'Plan')
    return (
      <CalendarBoard>
        <AgendaView />
      </CalendarBoard>
    );
  if (tab === 'Roadmap') return <Roadmap />;
  if (tab === 'Goals') return <Goals />;
  if (tab === 'Track') return <Tracker />;
  if (tab === 'Review') return <Review />;
  return <Today />;
}
