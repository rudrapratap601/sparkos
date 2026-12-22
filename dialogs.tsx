import Transfer from './transfer';
import { SyncSettings, useLink } from './cloud';
import {
  BreakDownForm,
  CategoriesForm,
  ItemForm,
  PlanForm,
  RecapForm,
  WeekReviewForm,
} from './roadmap-forms';
import { linkedGoal, periodLabel, periodOfDay, weekItems } from './roadmap';
import { logSession, occurrences, slotError, type Frequency } from './model';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  ArrowUpRight,
  BookOpen,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  Leaf,
  LockKeyhole,
  Moon,
  NotebookPen,
  Plus,
  Play,
  RefreshCw,
  Route,
  Sun,
  Target,
  Timer,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import {
  acceptBusy,
  agenda,
  busyProposal,
  clock,
  currentGoals,
  currentHabits,
  dateKey,
  duration,
  hourMinute,
  isCurrent,
  key,
  logHabit,
  markFor,
  parseTime,
  sample,
  score,
  shift,
  shortDay,
  upsert,
  validDate,
  type Goal,
  type Habit,
  type Method,
  type Mode,
  type Result,
  type Task,
} from './model';
import {
  Bar,
  Btn,
  Caption,
  Choices,
  NativeVeil,
  Col,
  entrance,
  Field,
  frost,
  gloss,
  Heading,
  IconBtn,
  Line,
  markThemeIntent,
  openStudyOS,
  Pill,
  Press,
  Row,
  Token,
  Txt,
  styles,
  useApp,
  useReducedMotion,
  type Dialog,
} from './ui';
import { FlowTimer, FlowSummary } from './flow';
import { ImportForm } from './history-view';
import { ChapterForm, JourneyView } from './journey-view';
import { LogTime } from './log-time';
import { useTiming } from './prefs';

type Body = { children: React.ReactNode };
const whole = (value: string, min = 1, max = 999999) =>
  /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max;
const modalTitles: Record<Dialog['kind'], string> = {
  search: 'Search SPARK OS',
  log: 'Log a study session',
  add: 'Add to your day',
  mode: 'Home mode',
  settings: 'Settings',
  reset: 'Reset sample workspace?',
  busy: 'Plan a busy day',
  note: 'Daily reflection',
  start: 'Start a focus session',
  focus: 'Focus',
  finish: 'Save session',
  check: 'Independent check',
  goal: 'SPARK goal',
  task: 'Activity',
  habit: 'Habit',
  mark: 'Log a habit',
  plan: 'Roadmap plan',
  breakdown: 'Break down',
  categories: 'Categories',
  item: 'Checklist item',
  review: 'Weekly review',
  recap: 'Year review',
  import: 'Import habit history',
  chapter: 'Chapter',
  journey: 'Journey',
  done: 'Log your time',
};
function Sheet({ children }: Body) {
  const { popup, c, close } = useApp();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  if (!popup) return null;
  const narrow = width < 580;
  const motion = !reduced && entrance;
  return (
    // The web animates the backdrop and panel separately so their blur never drops out mid-fade.
    <Modal
      animationType={Platform.OS === 'web' ? 'none' : 'fade'}
      transparent
      visible
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: narrow ? 'flex-end' : 'center',
        }}
      >
        <Pressable
          accessibilityLabel="Dismiss"
          onPress={close}
          style={[
            {
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: c.night ? 'rgba(8,6,5,.54)' : 'rgba(38,27,19,.34)',
            },
            frost(6, 115),
            motion && motion.fade,
          ]}
        />
        <View
          style={[
            {
              width: '100%',
              maxWidth: 555,
              maxHeight: height * (narrow ? 0.91 : 0.9),
              backgroundColor: c.glassSheet,
              borderWidth: 1,
              borderColor: c.edge,
              boxShadow: c.float,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderBottomRightRadius: narrow ? 0 : 24,
              borderBottomLeftRadius: narrow ? 0 : 24,
              overflow: 'hidden',
            },
            frost(30, 180),
            gloss(c),
            motion && (narrow ? motion.rise : motion.pop),
          ]}
        >
          <Row
            style={{
              paddingHorizontal: 23,
              paddingTop: 16,
              paddingBottom: 13,
              borderBottomWidth: 1,
              borderColor: c.rule,
            }}
          >
            <Txt w={3} size={21} style={styles.flex}>
              {modalTitles[popup.kind]}
            </Txt>
            <IconBtn label="Close" icon={X} onPress={close} box={34} size={18} bg={c.wash} />
          </Row>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: narrow ? 20 : 24,
              paddingBottom: narrow ? 38 : 24,
              gap: 17,
            }}
          >
            {children}
          </ScrollView>
          <NativeVeil />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
function Pair({ children }: Body) {
  const { width } = useWindowDimensions();
  return (
    <View style={{ flexDirection: width < 365 ? 'column' : 'row', gap: 14 }}>
      {React.Children.map(children, (child) => (
        <Col flex={width < 365 ? undefined : 1}>{child}</Col>
      ))}
    </View>
  );
}
function SmallText({ children }: Body) {
  const { c } = useApp();
  return (
    <Txt color={c.sub} size={13}>
      {children}
    </Txt>
  );
}
function Warning({ text }: { text: string }) {
  const { c } = useApp();
  if (!text) return null;
  return (
    <Txt w={2} color={c.red} size={13}>
      {text}
    </Txt>
  );
}
function Option({
  title,
  description,
  Icon,
  act,
  active,
}: {
  title: string;
  description: string;
  Icon: LucideIcon;
  act: () => void;
  active?: boolean;
}) {
  const { c } = useApp();
  return (
    <Press
      label={title}
      onPress={act}
      hover={c.wash}
      style={{
        padding: 13,
        borderRadius: 15,
        borderWidth: 1,
        borderColor: active ? c.accent : c.edge,
        backgroundColor: active ? c.mint : c.chip,
      }}
    >
      <Row gap={12}>
        <Token icon={Icon} />
        <Col gap={3} flex={1}>
          <Txt size={15} w={3}>
            {title}
          </Txt>
          <SmallText>{description}</SmallText>
        </Col>
        {active ? <Check color={c.accent} size={18} /> : <ChevronRight color={c.faint} size={17} />}
      </Row>
    </Press>
  );
}
function FindWorkspace() {
  const { db, day, open, setDay, navigate, close, notify, c } = useApp();
  const [text, search] = useState('');
  const query = text.trim().toLocaleLowerCase();
  const matches = (value: string) => !query || value.toLocaleLowerCase().includes(query);
  const results: { name: string; hint: string; icon: LucideIcon; action: () => void }[] = [];
  for (const tab of ['Today', 'Plan', 'Roadmap', 'Goals', 'Track', 'Review'] as const) {
    if (matches(tab))
      results.push({
        name: tab,
        hint: 'Workspace',
        icon: ChevronRight,
        action: () => {
          close();
          navigate(tab);
        },
      });
  }
  for (const plan of db.plans) {
    if (results.length > 40) break;
    const category = db.categories.find((x) => x.id === plan.category);
    if (query && matches(`${plan.title} ${plan.outcome} ${category?.name ?? ''}`))
      results.push({
        name: plan.title,
        hint: `Roadmap · ${periodLabel(plan.period, 'long')} · ${category?.name ?? ''}`,
        icon: Route,
        action: () => {
          close();
          navigate('Roadmap');
          open({ kind: 'plan', id: plan.id });
        },
      });
  }
  if (matches('StudyOS study pomodoro timer'))
    results.push({
      name: 'StudyOS',
      hint: 'Opens in a new tab',
      icon: ArrowUpRight,
      action: () => {
        close();
        openStudyOS().catch(() => notify('Could not open StudyOS.'));
      },
    });
  if (query && matches('Journey chapters semester trends milestones achievements'))
    results.push({
      name: 'Journey',
      hint: 'Chapters, 12-month trends and milestones',
      icon: Route,
      action: () => open({ kind: 'journey' }),
    });
  if (query && matches('Import habit history csv spreadsheet'))
    results.push({
      name: 'Import habit history',
      hint: 'Bring in daily values from a CSV',
      icon: Leaf,
      action: () => open({ kind: 'import' }),
    });
  for (const chapter of db.chapters) {
    if (query && matches(chapter.name))
      results.push({
        name: chapter.name,
        hint: `Chapter${chapter.closed ? ' · closed' : ''}`,
        icon: BookOpen,
        action: () => open({ kind: 'chapter', id: chapter.id }),
      });
  }
  for (const g of db.goals) {
    if (matches(`${g.name} ${g.area} ${g.milestone}`))
      results.push({
        name: g.name,
        hint: `Goal · ${g.area}${isCurrent(db, g) ? '' : ' · archived'}`,
        icon: Target,
        action: () => open({ kind: 'goal', id: g.id }),
      });
  }
  for (const h of db.habits) {
    if (matches(h.name))
      results.push({
        name: h.name,
        hint: isCurrent(db, h) ? `Log habit · ${shortDay(day)}` : 'Habit · archived',
        icon: Leaf,
        action: () => open({ kind: 'mark', id: h.id, day }),
      });
  }
  const tasks = db.tasks
    .filter((t) => matches(`${t.title} ${t.day}`))
    .sort(
      (a, b) =>
        Math.abs(Date.parse(a.day) - Date.parse(day)) - Math.abs(Date.parse(b.day) - Date.parse(day)) ||
        a.time - b.time,
    );
  for (const task of tasks) {
    results.push({
      name: task.title,
      hint: `${task.goal ? 'Goal activity' : 'Responsibility'} · ${shortDay(task.day)} · ${clock(task.time)}`,
      icon: CalendarPlus,
      action: () => {
        setDay(task.day);
        navigate('Plan');
        if (db.active?.task.id === task.id) open({ kind: 'focus' });
        else open({ kind: 'task', id: task.id });
      },
    });
  }
  return (
    <>
      <Field
        label="Find in workspace"
        autoFocus
        autoCorrect={false}
        placeholder="Activity, goal, habit or page"
        value={text}
        onChangeText={search}
        returnKeyType="search"
        onSubmitEditing={() => results[0]?.action()}
      />
      <Col gap={3}>
        {results.slice(0, 18).map((r, i) => (
          <Press
            key={`${i}-${r.name}`}
            label={`Open ${r.name}`}
            onPress={r.action}
            hover={c.wash}
            style={{ padding: 10, borderRadius: 10 }}
          >
            <Row>
              <Token size={32} icon={r.icon} bg={c.wash} color={c.sub} />
              <Col flex={1} gap={2}>
                <Txt w={2} lines={1}>
                  {r.name}
                </Txt>
                <Txt size={12} color={c.sub}>
                  {r.hint}
                </Txt>
              </Col>
              <ChevronRight size={15} color={c.faint} />
            </Row>
          </Press>
        ))}
        {!results.length && <SmallText>No matches. Try another title.</SmallText>}
        {results.length > 18 && (
          <SmallText>Showing the first 18 results. Type more to narrow your search.</SmallText>
        )}
      </Col>
    </>
  );
}
function Add() {
  const { open, day, db } = useApp();
  return (
    <>
      <SmallText>{shortDay(day)} · What would you like to add?</SmallText>
      <Option
        title="Goal activity"
        Icon={CalendarPlus}
        description={
          currentGoals(db).length
            ? 'A step toward an existing SPARK goal.'
            : 'Define a SPARK goal first.'
        }
        act={() => open({ kind: currentGoals(db).length ? 'task' : 'goal' })}
      />
      <Option
        title="Responsibility"
        Icon={ClipboardList}
        description="Reserve time without adding goal credit."
        act={() => open({ kind: 'task', goal: '' })}
      />
      <Option
        title="Study session"
        Icon={Timer}
        description="Record time from StudyOS or another timer."
        act={() => open({ kind: 'log' })}
      />
      <Option
        title="SPARK goal"
        Icon={Target}
        description="Define a result, reason and next step."
        act={() => open({ kind: 'goal' })}
      />
      <Option
        title="Daily habit"
        Icon={Leaf}
        description="Choose a unit and a busy-day minimum."
        act={() => open({ kind: 'habit' })}
      />
      <Option
        title="Reflection"
        Icon={NotebookPen}
        description="Private on this device by default."
        act={() => open({ kind: 'note' })}
      />
    </>
  );
}
function LogSession({ id, item }: Dialog) {
  const { db, day, today, change, close, notify, c } = useApp();
  const date = day > today ? today : day;
  const options = agenda(db, date).filter((t) => t.goal && (!t.done || t.id === id));
  const [taskId, choose] = useState(
    id ?? (item ? 'other' : (options.find((t) => !t.done)?.id ?? 'other')),
  );
  const task = db.tasks.find((t) => t.id === taskId);
  const step = db.steps.find((s) => s.id === item);
  const [title, setTitle] = useState(step?.text ?? '');
  const goals = currentGoals(db);
  const [goal, setGoal] = useState(
    (step && linkedGoal(db, db.plans.find((p) => p.id === step.plan))) ||
      (item ? '' : (goals[0]?.id ?? '')),
  );
  // This week's open roadmap items, so a session (from StudyOS or elsewhere) can count toward one.
  const weekly = weekItems(db, periodOfDay('week', date)).filter(
    (x) => !x.step.done || x.step.id === item,
  );
  const [itemId, setItem] = useState(item ?? '');
  const linked = task?.item ?? itemId;
  const [minutes, setMinutes] = useState(String(task?.minutes ?? 25));
  const [distracted, setDistracted] = useState('');
  const [idle, setIdle] = useState('');
  const [method, setMethod] = useState<Method>(task?.question ? 'Problem first' : 'Other');
  const [question, setQuestion] = useState(task?.question ?? '');
  const [error, warn] = useState('');
  const pickTask = (next: string) => {
    const found = db.tasks.find((t) => t.id === next);
    choose(next);
    if (found) {
      setMinutes(String(found.minutes));
      setQuestion(found.question);
      setMethod(found.question ? 'Problem first' : 'Other');
    }
  };
  const optional = (value: string) => (value.trim() === '' ? undefined : Number(value));
  function save(done: boolean) {
    if (!whole(minutes, 1, 720)) return warn('Enter the minutes you studied, from 1 to 720.');
    if (!task && !title.trim()) return warn('Name what you studied.');
    if (!task && !goal && !linked)
      return warn('Choose its SPARK goal or the roadmap item it worked on.');
    for (const value of [distracted, idle])
      if (value.trim() && !whole(value, 0, 720))
        return warn('Use whole minutes for distraction and idle time.');
    const lost = (optional(distracted) ?? 0) + (optional(idle) ?? 0);
    if (lost > Number(minutes)) return warn('Distracted and idle minutes cannot exceed the session.');
    if (method !== 'Other' && !question.trim())
      return warn('Add a fresh question for tomorrow, or choose Other.');
    change((s) =>
      logSession(s, {
        day: date,
        task,
        title,
        goal,
        minutes: Number(minutes),
        distracted: optional(distracted),
        idle: optional(idle),
        method,
        question,
        done: done && !!task,
        item: linked || undefined,
      }),
    );
    close();
    notify(
      method === 'Other'
        ? 'Study session logged'
        : `Session logged · check on ${shortDay(shift(date, 1))}`,
    );
  }
  return (
    <>
      <SmallText>
        Timed it in StudyOS or elsewhere? Record it here so goals, focus trends and next-day checks stay
        complete. {shortDay(date)}.
      </SmallText>
      <Txt w={2}>Activity</Txt>
      <Col gap={6}>
        {options.map((t) => (
          <Option
            key={t.id}
            title={t.title}
            description={`${clock(t.time)} · ${duration(t.minutes)} planned`}
            Icon={CalendarPlus}
            active={taskId === t.id}
            act={() => pickTask(t.id)}
          />
        ))}
        <Option
          title="Other activity"
          description="Not on today's plan"
          Icon={Plus}
          active={taskId === 'other'}
          act={() => choose('other')}
        />
      </Col>
      {!task && (
        <>
          <Field
            label="What did you study?"
            value={title}
            onChangeText={setTitle}
            placeholder="Python lists practice"
          />
          {goals.length ? (
            <Choices
              options={[...goals.map((g) => g.name), 'No goal']}
              value={goals.find((g) => g.id === goal)?.name ?? 'No goal'}
              onPick={(name) => setGoal(goals.find((g) => g.name === name)?.id ?? '')}
            />
          ) : (
            !linked && <Warning text="Create a SPARK goal, or pick a roadmap item below." />
          )}
        </>
      )}
      {!task?.item && weekly.length > 0 && (
        <Col gap={7}>
          <Txt w={2}>Roadmap item · optional</Txt>
          <Choices
            options={['None', ...weekly.map((x) => x.step.text)]}
            value={weekly.find((x) => x.step.id === itemId)?.step.text ?? 'None'}
            onPick={(text) => setItem(weekly.find((x) => x.step.text === text)?.step.id ?? '')}
          />
          <SmallText>Counts as study time on that item; it does not tick it.</SmallText>
        </Col>
      )}
      <Field
        label="Minutes studied"
        keyboardType="number-pad"
        value={minutes}
        onChangeText={setMinutes}
      />
      <Pair>
        <Field
          label="Distracted min · optional"
          keyboardType="number-pad"
          value={distracted}
          onChangeText={setDistracted}
        />
        <Field
          label="Idle min · optional"
          keyboardType="number-pad"
          value={idle}
          onChangeText={setIdle}
        />
      </Pair>
      <SmallText>
        Leave both blank if you didn’t track distractions — the session stays unrated instead of 100%.
      </SmallText>
      <Txt w={3}>How did you study?</Txt>
      <Choices
        options={['Problem first', 'Explanation first', 'Other'] as const}
        value={method}
        onPick={setMethod}
      />
      {method !== 'Other' && (
        <Field
          label="Fresh question for tomorrow"
          multiline
          value={question}
          onChangeText={setQuestion}
          hint="Same skill, new context. Answer it tomorrow without notes."
        />
      )}
      <Warning text={error} />
      {task ? (
        <>
          <Btn title="Log & complete activity" onPress={() => save(true)} />
          <Btn title="Log effort only" tone="line" onPress={() => save(false)} />
        </>
      ) : (
        <Btn title="Log session" onPress={() => save(false)} />
      )}
      <Txt size={12} color={c.faint}>
        Logged time counts as effort. Mastery still comes from next-day checks.
      </Txt>
    </>
  );
}
function Modes() {
  const { pin, setPin, close, db } = useApp();
  const modes: [Mode, string, LucideIcon][] = [
    ['Auto', 'Follow your routine and active sessions.', RefreshCw],
    ['Morning', 'Review the plan and decide what matters.', Sun],
    ['Focus', 'Put the next task front and centre.', Timer],
    ['Evening', 'Reflect and prepare for tomorrow.', Moon],
    ['Weekly', 'Compare effort with results.', CheckCheck],
  ];
  return (
    <>
      {modes.map(([mode, hint, Icon]) => (
        <Option
          key={mode}
          title={mode}
          description={hint}
          Icon={Icon}
          active={pin === mode}
          act={() => {
            setPin(mode);
            close();
          }}
        />
      ))}
      <SmallText>
        {db.active ? 'A running session stays visible until stopped. ' : ''}A manual view resets on the
        next local day or when you reopen. It never changes your plan.
      </SmallText>
    </>
  );
}
function Settings() {
  const link = useLink();
  const { db, open, change, notify, close } = useApp();
  const { timing, setTiming } = useTiming();
  const [start, setStart] = useState(hourMinute(db.wake));
  const [end, setEnd] = useState(hourMinute(db.bed));
  const { nickname, rename } = useApp();
  const [name, setName] = useState(nickname);
  const [review, setReview] = useState(db.weekly);
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const valid = parseTime(start) >= 0 && parseTime(end) > parseTime(start);
  return (
    <>
      <SyncSettings />
      <Caption>Appearance</Caption>
      <Choices
        value={db.dark ? 'Dark' : 'Light'}
        options={['Light', 'Dark']}
        onPick={(option) => {
          markThemeIntent();
          change((s) => ({ ...s, dark: option === 'Dark' }));
        }}
      />
      <Field
        label="Greeting name · this device"
        placeholder="Your first name"
        value={name}
        maxLength={24}
        onChangeText={setName}
      />
      <Caption>Study timing · this device</Caption>
      <Choices
        options={['StudyOS', 'SPARK timer'] as const}
        value={timing === 'spark' ? 'SPARK timer' : 'StudyOS'}
        onPick={(option) => setTiming(option === 'SPARK timer' ? 'spark' : 'studyos')}
      />
      <SmallText>
        {timing === 'spark'
          ? 'Start focus sessions inside SPARK with its timer, music and site blocker.'
          : 'Time your sessions in StudyOS. When you tick a goal activity here, SPARK asks how long you worked and logs it.'}
      </SmallText>
      <Heading title="Daily routine" />
      <Pair>
        <Field label="Wake · 24h" value={start} onChangeText={setStart} maxLength={5} />
        <Field label="Bedtime · 24h" value={end} onChangeText={setEnd} maxLength={5} />
      </Pair>
      <SmallText>
        Auto shows the morning plan around wake-up and reflection in the last 90 minutes of the day. A
        live timer always takes priority.
      </SmallText>
      <Txt w={2}>Weekly review evening</Txt>
      <Choices options={days} value={days[review]} onPick={(d) => setReview(days.indexOf(d))} />
      {!valid && <Warning text="Enter HH:MM times on the same day, bedtime after wake-up." />}
      <Btn
        title="Save routine"
        disabled={!valid}
        onPress={() => {
          rename(name);
          change((s) => ({ ...s, wake: parseTime(start), bed: parseTime(end), weekly: review }));
          close();
          notify('Routine saved');
        }}
      />
      <Line />
      <Heading title="Habit history and chapters" />
      <SmallText>
        Import daily values from a CSV (for example a spreadsheet you kept before SPARK), or close a
        chapter such as a semester and carry the goals and habits you want forward.
      </SmallText>
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        <Btn tone="line" title="Import habit history" onPress={() => open({ kind: 'import' })} />
        <Btn tone="line" title="Chapters and journey" onPress={() => open({ kind: 'journey' })} />
      </Row>
      <Line />
      {!link && (
        <>
          <Pill icon={LockKeyhole}>On this device only</Pill>
          <SmallText>
            No account or cloud sync. This workspace uses{' '}
            {Platform.OS === 'web'
              ? 'IndexedDB in this browser, for this site only'
              : 'SQLite in this Android installation'}
            . Clearing local data can erase your logs and private notes.
          </SmallText>
        </>
      )}
      <Transfer />
      {!link && (
        <Btn title="Reset sample workspace" tone="danger" onPress={() => open({ kind: 'reset' })} />
      )}
    </>
  );
}
function Reset() {
  const { change, close, notify, setDay, setPin, navigate } = useApp();
  return (
    <>
      <Txt>
        All local edits, timers, logs and private reflections in this prototype will be replaced with
        the initial example. This cannot be undone.
      </Txt>
      <Btn title="Keep my workspace" onPress={close} />
      <Btn
        title="Erase and reset"
        tone="danger"
        onPress={() => {
          const day = dateKey();
          change(() => sample(day));
          setDay(day);
          setPin('Auto');
          navigate('Today');
          close();
          notify('Sample workspace reset');
        }}
      />
    </>
  );
}
function GoalForm({ id }: Dialog) {
  const { db, day, change, notify, close, navigate } = useApp();
  const [data, set] = useState<Goal>(
    () =>
      db.goals.find((g) => g.id === id) ?? {
        id: key(),
        area: '',
        name: '',
        positive: '',
        why: '',
        milestone: '',
        target: 5,
        metric: 'Checks',
        started: day,
        date: shift(day, 28),
      },
  );
  const [target, setTarget] = useState(String(data.target));
  const [error, warn] = useState('');
  const fill = (field: keyof Goal) => (text: string) => set((v) => ({ ...v, [field]: text }));
  const save = () => {
    if (!data.name.trim() || !data.area.trim() || !data.milestone.trim())
      return warn('Give the goal a name, life area and milestone.');
    if (data.started !== undefined && (!validDate(data.started) || data.started > data.date))
      return warn('Set a start date on or before the review date.');
    if (!validDate(data.date) || !whole(target))
      return warn('Choose a real review date and a positive whole target.');
    if (!data.positive.trim() || !data.why.trim())
      return warn('Add a present-tense statement and your reason.');
    const goal = { ...data, target: Number(target), name: data.name.trim() };
    change((s) => ({ ...s, goals: upsert(s.goals, goal) }));
    navigate('Goals');
    close();
    notify('SPARK goal saved');
  };
  return (
    <>
      <Field
        label="S · Specific goal"
        placeholder="Build a working calendar"
        value={data.name}
        onChangeText={fill('name')}
      />
      <Pair>
        <Field
          label="Life area"
          placeholder="Engineering"
          value={data.area}
          onChangeText={fill('area')}
          maxLength={36}
        />
        <Field
          label="Review date"
          placeholder="YYYY-MM-DD"
          value={data.date}
          onChangeText={fill('date')}
        />
      </Pair>
      <Field
        label="Start date"
        placeholder="YYYY-MM-DD"
        value={data.started ?? ''}
        onChangeText={fill('started')}
      />
      <Field
        label="P · Positive & present"
        placeholder="I build features that work independently."
        value={data.positive}
        onChangeText={fill('positive')}
        multiline
      />
      <Field
        label="A · Ambitious target"
        value={target}
        keyboardType="number-pad"
        onChangeText={setTarget}
      />
      <Choices options={['Checks', 'Actions'] as const} value={data.metric} onPick={fill('metric')} />
      <SmallText>
        Checks count independently solved follow-ups. Actions count completed goal tasks. Neither counts
        time as proof of mastery.
      </SmallText>
      <Field
        label="R · Reasoning"
        placeholder="Why does this matter now?"
        value={data.why}
        onChangeText={fill('why')}
        multiline
      />
      <Field
        label="K · Kinetic milestone"
        placeholder="Ship the first weekly view"
        value={data.milestone}
        onChangeText={fill('milestone')}
      />
      <Warning text={error} />
      <Btn title="Save goal" onPress={save} />
    </>
  );
}
function TaskForm({ id, goal, day: preset, time, minutes, copy, title }: Dialog) {
  const { db, day, change, close, notify, c, setDay, navigate, tab } = useApp();
  const source = copy ? db.tasks.find((t) => t.id === copy) : undefined;
  const [repeat, repeatEvery] = useState<Frequency>('Once');
  const [copies, repeatCount] = useState('3');
  const [data, set] = useState<Task>(
    () =>
      db.tasks.find((t) => t.id === id) ?? {
        id: key(),
        title: source?.title ?? title ?? '',
        time: time ?? source?.time ?? 720,
        day: preset ?? day,
        minutes: minutes ?? source?.minutes ?? 25,
        goal: source?.goal ?? goal ?? currentGoals(db)[0]?.id ?? '',
        tint: source?.tint,
        done: false,
        fixed: false,
        step: source?.step ?? '',
        question: source?.question ?? '',
      },
  );
  const [start, setStart] = useState(hourMinute(time ?? data.time));
  const [length, setLength] = useState(String(data.minutes));
  const [error, warn] = useState('');
  const [removing, remove] = useState(false);
  const fill = (field: keyof Task) => (value: string | boolean) =>
    set((d) => ({ ...d, [field]: value }));
  const validTime = parseTime(start);
  const other = db.tasks.find(
    (t) =>
      t.id !== data.id &&
      t.day === data.day &&
      t.time + t.minutes > validTime &&
      t.time < validTime + Number(length),
  );
  const save = () => {
    if (!data.title.trim() || !validDate(data.day))
      return warn('Enter a title and a date as YYYY-MM-DD.');
    if (validTime < 0 || !whole(length, 1, 1440) || validTime + Number(length) > 1440)
      return warn('Choose a valid 24-hour time and a duration that fits the day.');
    const previous = db.tasks.find((t) => t.id === id);
    const changedSlot =
      !previous ||
      previous.day !== data.day ||
      previous.time !== validTime ||
      previous.minutes !== Number(length);
    if (previous?.fixed && data.fixed && changedSlot)
      return warn('Switch this fixed activity to Flexible before changing its slot.');
    if (previous?.done && changedSlot) return warn('Reopen a completed activity before moving it.');
    if (previous && previous.id === db.active?.task.id)
      return warn('Finish this focus session before editing its activity.');
    if (repeat !== 'Once' && !whole(copies, 2, 52))
      return warn('Choose 2 to 52 occurrences, including the first.');
    if (repeat === 'Weekdays' && [0, 6].includes(new Date(data.day + 'T12:00:00').getDay()))
      return warn('Start weekday repeats on Monday to Friday.');
    const task = {
      ...data,
      title: data.title.trim(),
      time: validTime,
      minutes: Number(length),
      question: data.goal ? data.question : '',
      step: data.goal ? data.step : '',
    };
    const sequence = occurrences(task, repeat, Number(copies));
    if (changedSlot || sequence.length > 1) {
      for (const item of sequence) {
        const conflict = slotError(db.tasks, item, item.id);
        if (conflict) return warn(conflict + ' Choose another time. No changes were saved.');
      }
    }
    change((s) => ({
      ...s,
      tasks: sequence.reduce((items, current) => upsert(items, current), s.tasks),
    }));
    setDay(data.day);
    if (tab !== 'Today') navigate('Plan');
    close();
    notify(sequence.length === 1 ? 'Activity saved' : `${sequence.length} activities scheduled`);
  };
  return (
    <>
      {currentGoals(db).length ? (
        <Choices
          value={data.goal ? 'Goal activity' : 'Responsibility'}
          options={['Goal activity', 'Responsibility']}
          onPick={(v) =>
            fill('goal')(v === 'Goal activity' ? (currentGoals(db)[0]?.id ?? '') : '')
          }
        />
      ) : (
        <SmallText>Responsibility · Create a SPARK goal to link future activities.</SmallText>
      )}
      <Field
        label="Activity name"
        placeholder="What will you do?"
        value={data.title}
        onChangeText={fill('title')}
      />
      {!!data.goal && (
        <Col gap={7}>
          <Txt w={2}>Linked SPARK goal</Txt>
          {db.goals
            .filter((g) => isCurrent(db, g) || g.id === data.goal)
            .map((g) => (
              <Press
                label={g.name}
                key={g.id}
                onPress={() => fill('goal')(g.id)}
                style={{
                  borderRadius: 10,
                  padding: 11,
                  backgroundColor: data.goal === g.id ? c.mint : c.wash,
                }}
              >
                <Row>
                  <Txt color={data.goal === g.id ? c.accent : c.sub} w={2} style={styles.flex}>
                    {g.name}
                  </Txt>
                  {g.id === data.goal && <Check size={16} color={c.accent} />}
                </Row>
              </Press>
            ))}
        </Col>
      )}
      <Field label="Date · YYYY-MM-DD" value={data.day} onChangeText={fill('day')} />
      <Pair>
        <Field label="Time · 24h" value={start} onChangeText={setStart} maxLength={5} />
        <Field label="Minutes" value={length} keyboardType="number-pad" onChangeText={setLength} />
      </Pair>
      <Choices
        options={['Flexible', 'Fixed']}
        value={data.fixed ? 'Fixed' : 'Flexible'}
        onPick={(v) => fill('fixed')(v === 'Fixed')}
      />
      {!!data.goal && (
        <>
          <Field
            label="First small step"
            value={data.step}
            onChangeText={fill('step')}
            placeholder="Open the lab and write a test case"
          />
          <Field
            label="Fresh next-day question · optional"
            value={data.question}
            multiline
            onChangeText={fill('question')}
            placeholder="How will you test this skill differently?"
          />
        </>
      )}
      {!id && (
        <Col gap={8}>
          <Txt w={2}>Repeat</Txt>
          <Choices
            options={['Once', 'Daily', 'Weekdays', 'Weekly'] as const}
            value={repeat}
            onPick={repeatEvery}
          />
          {repeat !== 'Once' && (
            <Field
              label="Total occurrences"
              keyboardType="number-pad"
              value={copies}
              onChangeText={repeatCount}
              hint="Includes the first one. Each copy can be edited independently."
            />
          )}
        </Col>
      )}
      <Col gap={8}>
        <Txt w={2}>Calendar colour</Txt>
        <Choices
          options={['Auto', 'Mint', 'Iris', 'Coral', 'Blue', 'Gold'] as const}
          value={data.tint ?? 'Auto'}
          onPick={(v) => set((d) => ({ ...d, tint: v === 'Auto' ? undefined : v }))}
        />
      </Col>
      {!!other && !data.done && (
        <SmallText>
          Also scheduled: {other.title} · {clock(other.time)}
        </SmallText>
      )}
      <Warning text={error} />
      <Btn title="Save activity" onPress={save} />
      {!!id && (
        <Btn
          title={removing ? 'Confirm removal' : 'Remove activity'}
          icon={Trash2}
          tone="danger"
          onPress={() => {
            if (!removing) {
              remove(true);
              return;
            }
            change((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }));
            close();
            notify('Activity removed · past session logs kept');
          }}
        />
      )}
    </>
  );
}
function HabitForm({ id }: Dialog) {
  const { db, change, close, navigate, notify } = useApp();
  const existing = db.habits.find((h) => h.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [unit, setUnit] = useState(existing?.unit ?? 'min');
  const [target, setTarget] = useState(String(existing?.target ?? 20));
  const [minimum, setMinimum] = useState(String(existing?.minimum ?? 0));
  const [minutes, setMinutes] = useState(String(existing?.minutes ?? 5));
  const [error, warn] = useState('');
  const timed = /^(min|mins|minutes?)$/i.test(unit.trim());
  const save = () => {
    const time = Number(minimum) === 0 ? 0 : Number(timed ? minimum : minutes);
    if (!name.trim() || !unit.trim() || !whole(target) || !whole(minimum, 0, Number(target)))
      return warn('Use a name, a unit, and a minimum between zero and your usual target.');
    if (Number(minimum) > 0 && !whole(String(time), 1, 1440))
      return warn('Enter a realistic time allowance for the minimum.');
    const habit: Habit = {
      id: existing?.id ?? key(),
      name: name.trim(),
      unit: unit.trim(),
      target: Number(target),
      minimum: Number(minimum),
      minutes: time,
      icon: existing?.icon ?? 'Habit',
    };
    change((s) => ({ ...s, habits: upsert(s.habits, habit) }));
    navigate('Track');
    close();
    notify('Habit saved · earlier logs keep their units and targets');
  };
  return (
    <>
      <Field label="Habit name" value={name} onChangeText={setName} placeholder="Morning practice" />
      <Field
        label="Unit"
        value={unit}
        onChangeText={setUnit}
        maxLength={16}
        placeholder="min, pages, repetitions"
      />
      <Pair>
        <Field label="Usual target" keyboardType="number-pad" value={target} onChangeText={setTarget} />
        <Field
          label="Busy-day minimum"
          keyboardType="number-pad"
          value={minimum}
          onChangeText={setMinimum}
        />
      </Pair>
      {!timed && Number(minimum) > 0 && (
        <Field
          label="Minutes needed for the minimum"
          value={minutes}
          onChangeText={setMinutes}
          keyboardType="number-pad"
        />
      )}
      <SmallText>
        Choose zero if you don’t need to protect this habit. A minimum only replaces your usual target
        for an accepted busy day. Previous logs keep their original target.
      </SmallText>
      <Warning text={error} />
      <Btn title="Save habit" onPress={save} />
    </>
  );
}
function Mark({ id, day: chosen }: Dialog) {
  const { db, day, change, close, notify, c } = useApp();
  const date = chosen ?? day;
  const h = db.habits.find((item) => item.id === id)!;
  const status = markFor(db, h, date);
  const [value, set] = useState(status.logged ? String(status.amount) : '');
  const store = (n: number | null) => {
    change((s) => logHabit(s, h, date, n));
    close();
    notify(n == null ? 'Entry cleared' : `${h.name} · ${n} ${status.unit} saved`);
  };
  return (
    <>
      <SmallText>
        {shortDay(date)} · {status.minimum ? 'Protected minimum' : 'Daily target'}: {status.target}{' '}
        {status.unit}
      </SmallText>
      <Field
        label={`${h.name} · total ${status.unit}`}
        keyboardType="number-pad"
        value={value}
        onChangeText={set}
        placeholder="0"
      />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {[1, 5, 10].map((n) => (
          <Btn
            key={n}
            title={`+${n}`}
            small
            tone="line"
            onPress={() => set(String((parseInt(value) || 0) + n))}
          />
        ))}
        <Btn title="Use target" small tone="soft" onPress={() => set(String(status.target))} />
      </Row>
      <Bar fraction={Number(value) / status.target} />
      <Txt color={c.sub} size={13}>
        Zero means you did not do this activity. Clear the entry if you don’t know.
      </Txt>
      <Btn title="Save log" disabled={!whole(value, 0, 9999999)} onPress={() => store(Number(value))} />
      {status.logged && <Btn title="Clear entry" tone="text" onPress={() => store(null)} />}
    </>
  );
}
function BusyDay() {
  const { db, c, day, change, close, notify } = useApp();
  const list = agenda(db, day);
  const open = list.filter((t) => !t.done && !t.fixed && t.id !== db.active?.task.id);
  const [time, setTime] = useState(String(db.busy[day]?.budget ?? 40));
  const [lead, pick] = useState(open.find((t) => t.goal)?.id ?? open[0]?.id ?? '');
  const [moved, setMoved] = useState<string[]>([]);
  const proposal = busyProposal(db, day, Number(time), lead, moved);
  const { plan, reserved, conflict } = proposal;
  const fixed = list.filter((t) => !t.done && (t.fixed || t.id === db.active?.task.id));
  const commit = () => {
    change((s) => acceptBusy(s, day, proposal));
    close();
    notify('Busy day accepted · normal targets resume tomorrow');
  };
  return (
    <>
      <SmallText>
        {shortDay(day)} · Nothing changes until you accept. Leave out time for fixed commitments, breaks
        and sleep.
      </SmallText>
      <Field
        label="Free minutes available"
        value={time}
        onChangeText={setTime}
        keyboardType="number-pad"
      />
      <Col gap={9} style={{ backgroundColor: c.wash, padding: 15, borderRadius: 14 }}>
        <Heading title="Protected">
          <Pill>{reserved} min left to reserve</Pill>
        </Heading>
        {currentHabits(db)
          .filter((h) => h.minimum > 0)
          .map((h) => (
            <Row key={h.id}>
              <Txt style={styles.flex}>{h.name}</Txt>
              <Txt w={2}>
                {h.minimum} {h.unit} {markFor(db, h, day).amount >= h.minimum ? '· met' : ''}
              </Txt>
            </Row>
          ))}
        {fixed.map((t) => (
          <Row key={t.id}>
            <LockKeyhole size={15} color={c.sub} />
            <Txt style={styles.flex}>{t.title}</Txt>
            <Txt size={13}>{clock(t.time)}</Txt>
          </Row>
        ))}
      </Col>
      {!!open.length && (
        <Col gap={9}>
          <Txt size={16} w={3}>
            Choose the lead activity
          </Txt>
          <SmallText>
            Tap a title to prioritise it. Move a lower-priority activity or adjust free time to revise
            the proposal.
          </SmallText>
          {plan.proposed.map((item) => {
            const old = open.find((t) => t.id === item.id)!;
            const later = item.day !== day;
            const selected = item.id === lead;
            return (
              <Col
                key={item.id}
                gap={7}
                style={{
                  padding: 13,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: selected ? c.accent : c.rule,
                }}
              >
                <Press
                  label={`Prioritise ${item.title}`}
                  onPress={() => {
                    pick(item.id);
                    setMoved((m) => m.filter((x) => x !== item.id));
                  }}
                >
                  <Row>
                    <Txt w={3} style={styles.flex}>
                      {item.title}
                    </Txt>
                    {selected && <Pill>Lead</Pill>}
                  </Row>
                </Press>
                <Row gap={7}>
                  <Txt size={13} color={later ? c.amber : c.sub} style={styles.flex}>
                    {later
                      ? `Tomorrow · ${clock(item.time)}`
                      : item.minutes === old.minutes
                        ? `Keep ${duration(old.minutes)}`
                        : `${old.minutes} → ${item.minutes} min`}
                  </Txt>
                  {!selected && (
                    <Btn
                      small
                      tone="text"
                      title={later ? 'Bring forward' : 'Defer'}
                      onPress={() => {
                        if (later) {
                          pick(item.id);
                          setMoved((m) => m.filter((x) => x !== item.id));
                        } else setMoved((m) => [...m, item.id]);
                      }}
                    />
                  )}
                </Row>
              </Col>
            );
          })}
        </Col>
      )}
      <Warning text={conflict} />
      <Btn title="Accept busy day" icon={Check} disabled={!!conflict} onPress={commit} />
      <Btn title="Keep current plan" tone="text" onPress={close} />
    </>
  );
}
function Start({ id, quick, minutes }: Dialog) {
  const { db, open, change } = useApp();
  const task = db.tasks.find((t) => t.id === id)!;
  const [method, onPick] = useState<Method>(task.question ? 'Problem first' : 'Other');
  const [time, setTime] = useState(String(quick ? 5 : (minutes ?? task.minutes)));
  const [question, setQuestion] = useState(task.question);
  const [error, warn] = useState('');
  const begin = () => {
    if (!whole(time, 1, 720)) return warn('Enter a session from 1 to 720 minutes.');
    if (method !== 'Other' && !question.trim())
      return warn('Choose a fresh next-day question or select Other for a regular session.');
    const timer = {
      id: key(),
      task,
      goalMinutes: Number(time),
      start: Date.now(),
      banked: 0,
      method,
      question: method === 'Other' ? '' : question.trim(),
      interruptions: 0,
      focus: { distracted: 0, idle: 0 },
    };
    change((s) => (s.active ? s : { ...s, active: timer }));
    open({ kind: 'focus' });
  };
  return (
    <>
      <Col gap={5}>
        <Txt size={21} w={3}>
          {task.title}
        </Txt>
        <SmallText>{task.step || 'Give this activity your full attention.'}</SmallText>
      </Col>
      <Field label="Focus minutes" keyboardType="number-pad" value={time} onChangeText={setTime} />
      <Txt w={3}>How will you study?</Txt>
      <Choices
        options={['Problem first', 'Explanation first', 'Other'] as const}
        value={method}
        onPick={onPick}
      />
      {method === 'Other' ? (
        <SmallText>Record focused work without scheduling a learning check.</SmallText>
      ) : (
        <>
          <SmallText>
            {method === 'Problem first'
              ? 'Try a problem, then study the explanation.'
              : 'Study the explanation, then try the problem.'}{' '}
            Finish by checking your work.
          </SmallText>
          <Field
            label="Fresh question for tomorrow"
            multiline
            value={question}
            onChangeText={setQuestion}
            hint="Use the same skill in a different context."
          />
        </>
      )}
      <Warning text={error} />
      <Btn title="Start timer" icon={Play} fill onPress={begin} />
    </>
  );
}
function CheckForm({ id }: Dialog) {
  const { db, day, today, change, close, notify } = useApp();
  const run = db.sessions.find((s) => s.id === id)!;
  const [result, pick] = useState<Result | undefined>(run.result);
  const date = run.checkedOn ?? day;
  return (
    <>
      <Pill icon={BookOpen}>
        {run.method} · {shortDay(run.date)}
      </Pill>
      <Txt size={19} w={3}>
        {run.question}
      </Txt>
      <SmallText>
        Try it without notes or hints. Record your first attempt before you look up the answer.{' '}
        {date > today ? 'This is a sample next-day preview. ' : ''}
        {date !== run.due ? 'Late results are shown separately.' : ''}
      </SmallText>
      <Option
        title="Independent"
        description="Solved correctly without help."
        Icon={CheckCheck}
        active={result === 'Independent'}
        act={() => pick('Independent')}
      />
      <Option
        title="Needed help"
        description="Attempted but not yet solved unaided."
        Icon={BookOpen}
        active={result === 'Needed help'}
        act={() => pick('Needed help')}
      />
      <Option
        title="Not measured"
        description="No valid attempt. Exclude from the score."
        Icon={RefreshCw}
        active={result === 'Not measured'}
        act={() => pick('Not measured')}
      />
      <Btn
        title="Save result"
        disabled={!result}
        onPress={() => {
          if (!result) return;
          change((s) => score(s, run.id, date, result));
          close();
          notify(result === 'Not measured' ? 'Check excluded from score' : 'Result recorded');
        }}
      />
    </>
  );
}
function Note() {
  const { db, day, change, notify, close } = useApp();
  const link = useLink();
  const mine = db.reflections[day];
  const synced = db.shared?.[day];
  const [localText, writeLocal] = useState(mine ?? '');
  const [accountText, writeAccount] = useState(synced ?? '');
  const [account, choose] = useState(!!synced && !mine);
  const [confirm, ask] = useState<'delete' | 'share' | 'stop' | null>(null);
  const note = account ? accountText : localText;
  const save = (action: 'save' | 'delete' | 'share' | 'stop') => {
    if (action !== 'save' && confirm !== action) {
      ask(action);
      return;
    }
    if (action === 'share' && (!link || synced || account)) return;
    if (action === 'stop' && (!account || mine || localText)) return;
    change((s) => {
      const reflections = { ...s.reflections };
      const shared = { ...s.shared };
      if (action === 'share') {
        shared[day] = note.trim();
        delete reflections[day];
      } else if (action === 'stop') {
        reflections[day] = note.trim();
        delete shared[day];
      } else if (action === 'delete') {
        if (account) delete shared[day];
        else delete reflections[day];
      } else if (account) shared[day] = note.trim();
      else reflections[day] = note.trim();
      return { ...s, reflections, shared };
    });
    close();
    notify(
      action === 'delete'
        ? 'Reflection removed'
        : action === 'stop'
          ? 'Kept here · account removal queued'
          : action === 'share' || account
            ? 'Saved for sync'
            : 'Saved on this device only',
    );
  };
  return (
    <>
      {link && !!synced && (
        <Choices
          options={['Device note', 'Synced note'] as const}
          value={account ? 'Synced note' : 'Device note'}
          onPick={(choice) => {
            ask(null);
            choose(choice === 'Synced note');
          }}
        />
      )}
      <Pill icon={LockKeyhole}>
        {account ? 'Synced to your private account' : 'On this device only'}
      </Pill>
      <Field
        label={`What helped on ${shortDay(day)}?`}
        value={note}
        onChangeText={(text) => {
          ask(null);
          if (account) writeAccount(text);
          else writeLocal(text);
        }}
        multiline
        style={{ minHeight: 156 }}
        autoCorrect={false}
        spellCheck={false}
        placeholder="One small win and one thing to try tomorrow…"
      />
      <SmallText>
        {account
          ? 'Changes to this note sync across your signed-in devices. Notes are excluded from restore points and exports.'
          : link
            ? 'Private by default. This device note stays out of sync, coaching and backups. Clearing local storage removes it.'
            : 'This note is not synced or backed up. Keep this browser or installation private. Clearing its storage removes your note.'}
      </SmallText>
      <Btn
        title={account ? 'Save synced note' : 'Save reflection'}
        disabled={!note.trim()}
        onPress={() => save('save')}
      />
      {link && !account && !synced && (
        <>
          {confirm === 'share' && (
            <SmallText>
              Move this date’s note to Supabase? It will be stored in your account and cached on your
              signed-in devices. Other dates stay private.
            </SmallText>
          )}
          <Btn
            title={confirm === 'share' ? 'Confirm sync for this note' : 'Sync this reflection'}
            tone="soft"
            disabled={!note.trim()}
            onPress={() => save('share')}
          />
        </>
      )}
      {account && !mine && !localText && (
        <>
          {confirm === 'stop' && (
            <SmallText>
              Keep a private copy here and remove this note from your account on sync. Offline devices
              retain cached copies until they reconnect.
            </SmallText>
          )}
          <Btn
            title={confirm === 'stop' ? 'Confirm keep only here' : 'Stop syncing this note'}
            tone="line"
            disabled={!note.trim()}
            onPress={() => save('stop')}
          />
        </>
      )}
      {account && !!mine && (
        <SmallText>
          There is also a separate private note here. Removing the synced note does not delete the
          private one.
        </SmallText>
      )}
      {!!(account ? synced : mine) && (
        <Btn
          title={
            confirm === 'delete'
              ? 'Confirm deletion'
              : account
                ? 'Delete synced note'
                : 'Delete reflection'
          }
          tone="danger"
          onPress={() => save('delete')}
        />
      )}
    </>
  );
}
function BodyFor(props: Dialog) {
  switch (props.kind) {
    case 'goal':
      return <GoalForm {...props} />;
    case 'task':
      return <TaskForm {...props} />;
    case 'start':
      return <Start {...props} />;
    case 'habit':
      return <HabitForm {...props} />;
    case 'mark':
      return <Mark {...props} />;
    case 'focus':
      return <FlowTimer />;
    case 'finish':
      return <FlowSummary />;
    case 'check':
      return <CheckForm {...props} />;
    case 'busy':
      return <BusyDay />;
    case 'mode':
      return <Modes />;
    case 'add':
      return <Add />;
    case 'log':
      return <LogSession {...props} />;
    case 'search':
      return <FindWorkspace />;
    case 'settings':
      return <Settings />;
    case 'reset':
      return <Reset />;
    case 'note':
      return <Note />;
    case 'plan':
      return <PlanForm {...props} />;
    case 'breakdown':
      return <BreakDownForm {...props} />;
    case 'categories':
      return <CategoriesForm />;
    case 'item':
      return <ItemForm {...props} />;
    case 'review':
      return <WeekReviewForm {...props} />;
    case 'recap':
      return <RecapForm {...props} />;
    case 'import':
      return <ImportForm />;
    case 'chapter':
      return <ChapterForm {...props} />;
    case 'journey':
      return <JourneyView />;
    case 'done':
      return <LogTime {...props} />;
  }
}
export default function Dialogs() {
  const { popup, db } = useApp();
  if (!popup || (!db.active && (popup.kind === 'focus' || popup.kind === 'finish'))) return null;
  return (
    <Sheet key={popup.kind + (['focus', 'finish'].includes(popup.kind) ? (db.active?.id ?? '') : '')}>
      <BodyFor {...popup} />
    </Sheet>
  );
}
