import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  ArrowUpRight,
  CalendarPlus,
  CalendarRange,
  Check,
  Clock3,
  Flame,
  FlaskConical,
  Gauge,
  GraduationCap,
  Hourglass,
  Leaf,
  ListRestart,
  MessageCircle,
  Milestone,
  Route,
  Plus,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import {
  clock,
  currentHabits,
  dateKey,
  duration,
  habitUnit,
  habitValue,
  logHabit,
  markFor,
  prettyDay,
  shift,
  shortDay,
  week,
  type Habit,
} from './model';
import { habitStreak, recommend, type Action, type Kind, type Recommendation } from './engine';
import { QUOTES } from './quotes';
import { readLocal, writeLocal } from './storage';
import { useLink } from './cloud';
import {
  Bar,
  Btn,
  Caption,
  Card,
  Col,
  Display,
  gloss,
  IconBtn,
  Line,
  Press,
  Row,
  Token,
  Txt,
  styles,
  useApp,
} from './ui';
import { zoomTo } from './roadmap-store';

const icons: Record<Kind, LucideIcon> = {
  start: Plus,
  check: GraduationCap,
  streak: Flame,
  habit: Leaf,
  slip: TrendingDown,
  pace: Target,
  plan: CalendarPlus,
  overdue: ListRestart,
  load: Gauge,
  slot: Clock3,
  focus: ShieldCheck,
  method: FlaskConical,
  boost: Sparkles,
  week: Route,
  next: CalendarRange,
  stage: Milestone,
  quiet: Hourglass,
};
const evidenceLabel = {
  Observation: 'From your records',
  Pattern: 'Pattern · not proof',
  Experiment: 'Experiment',
};

export function useRecommendations() {
  const { db, day, today, now } = useApp();
  const minute = Math.floor(now / 60000);
  return useMemo(() => {
    const time = new Date(minute * 60000);
    return recommend(db, day, today, time.getHours() * 60 + time.getMinutes());
  }, [db, day, today, minute]);
}

let hidden = { day: '', ids: [] as string[] };
const listeners = new Set<() => void>();
const KEY = 'spark-os:dismissed';
function useHidden(today: string) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    readLocal(KEY)
      .then((saved) => {
        const value = saved as typeof hidden | null;
        if (value?.day === today && Array.isArray(value.ids) && hidden.day !== today) {
          hidden = value;
          listeners.forEach((fn) => fn());
        }
      })
      .catch(() => {});
    return () => {
      listeners.delete(listener);
    };
  }, [today]);
  const ids = hidden.day === today ? hidden.ids : [];
  const update = (next: string[]) => {
    hidden = { day: today, ids: next };
    void writeLocal(KEY, hidden).catch(() => {});
    listeners.forEach((fn) => fn());
  };
  return { ids, hide: (id: string) => update([...ids, id]), restore: () => update([]) };
}

export function useRun() {
  const { open, navigate } = useApp();
  return (action: Action) => {
    switch (action.kind) {
      case 'check':
        return open({ kind: 'check', id: action.id });
      case 'task':
        return action.id
          ? open({ kind: 'task', id: action.id, time: action.time })
          : open({
              kind: 'task',
              goal: action.goal,
              title: action.title,
              day: action.day,
              time: action.time,
              minutes: action.minutes,
            });
      case 'mark':
        return open({ kind: 'mark', id: action.id, day: action.day });
      case 'habit':
        return open({ kind: 'habit', id: action.id });
      case 'goal':
        return open({ kind: 'goal', id: action.id });
      case 'busy':
        return open({ kind: 'busy' });
      case 'log':
        return open({ kind: 'log' });
      case 'tab':
        return navigate(action.tab);
      case 'item':
        return open({ kind: 'item', id: action.id });
      case 'review':
        return open({ kind: 'review', period: action.period });
      case 'roadmap':
        if (action.id) return open({ kind: 'plan', id: action.id });
        if (action.level && action.period && action.category)
          return open({
            kind: 'plan',
            level: action.level,
            period: action.period,
            category: action.category,
          });
        if (action.view) zoomTo(action.view, action.period ?? null);
        return navigate('Roadmap');
    }
  };
}

function Item({ item, hide, first }: { item: Recommendation; hide: () => void; first: boolean }) {
  const { c } = useApp();
  const run = useRun();
  const Icon = icons[item.kind];
  const urgent = item.score >= 80;
  return (
    <Row
      gap={11}
      style={{
        alignItems: 'flex-start',
        paddingTop: first ? 0 : 12,
        borderTopWidth: first ? 0 : 1,
        borderColor: c.rule,
      }}
    >
      <Token icon={Icon} size={32} bg={urgent ? c.peach : c.wash} color={urgent ? c.rust : c.accent} />
      <Col flex={1} gap={4}>
        <Txt w={3} size={14} lines={2}>
          {item.title}
        </Txt>
        <Txt size={12} color={c.sub} style={{ lineHeight: 17 }}>
          {item.reason}
        </Txt>
        <Row gap={8} style={{ marginTop: 4, flexWrap: 'wrap' }}>
          <Btn
            small
            title={item.label}
            label={`${item.label}: ${item.title}`}
            onPress={() => run(item.action)}
          />
          <Txt
            size={11}
            w={2}
            color={item.evidence === 'Observation' ? c.faint : c.amber}
            style={styles.flex}
          >
            {evidenceLabel[item.evidence]}
          </Txt>
          <IconBtn icon={X} label={`Dismiss ${item.title}`} size={14} box={28} onPress={hide} />
        </Row>
      </Col>
    </Row>
  );
}

function CoachVoice({
  items,
  intents,
}: {
  items: Recommendation[];
  intents: ('day' | 'start' | 'week')[];
}) {
  const link = useLink();
  const { c, nickname } = useApp();
  const [reply, setReply] = useState<{
    text?: string;
    error?: string;
    busy?: boolean;
    consent?: boolean;
  }>({});
  if (!link?.ai || !items.length) return null;
  const labels = { day: 'Plan my day', start: 'Where do I start?', week: 'Review my week' };
  async function ask(intent: 'day' | 'start' | 'week') {
    if (!link) return;
    if (!link.aiConsent) {
      setReply({ consent: true });
      return;
    }
    setReply({ busy: true });
    try {
      const payload = items
        .slice(0, 6)
        .map(({ title, reason, evidence }) => ({ title, reason, evidence }));
      setReply({ text: await link.coach(intent, payload, nickname) });
    } catch (error) {
      setReply({ error: error instanceof Error ? error.message : 'AI coach unavailable.' });
    }
  }
  return (
    <Col gap={9} style={{ padding: 12, borderRadius: 12, backgroundColor: c.wash }}>
      <Row gap={6} style={{ flexWrap: 'wrap' }}>
        <Sparkles size={15} color={c.accent} />
        {intents.map((intent) => (
          <Btn
            key={intent}
            small
            tone="line"
            title={labels[intent]}
            disabled={reply.busy}
            onPress={() => ask(intent)}
          />
        ))}
      </Row>
      {reply.consent && (
        <Col gap={8}>
          <Txt size={12} color={c.sub}>
            Send these recommendation titles and reasons to Groq for wording? They can include goal,
            habit, activity and roadmap plan names. Reflections and raw history are never sent.
          </Txt>
          <Row gap={8}>
            <Btn
              small
              title="Allow on this device"
              onPress={() => {
                link.allowAi(true);
                setReply({});
              }}
            />
            <Btn small tone="text" title="Not now" onPress={() => setReply({})} />
          </Row>
        </Col>
      )}
      {reply.busy && (
        <Txt size={12} color={c.sub}>
          Asking your coach…
        </Txt>
      )}
      {!!reply.text && (
        <Col gap={5}>
          <Row gap={6}>
            <MessageCircle size={14} color={c.accent} />
            <Caption>SPARK coach · AI wording</Caption>
          </Row>
          <Txt size={13} style={{ lineHeight: 19 }}>
            {reply.text}
          </Txt>
          <Txt size={11} color={c.faint}>
            Worded by Groq from the recommendations above. Check the facts before acting.
          </Txt>
        </Col>
      )}
      {!!reply.error && (
        <Txt size={12} color={c.red}>
          {reply.error}
        </Txt>
      )}
    </Col>
  );
}

export function Recommendations({ limit = 3, full = false }: { limit?: number; full?: boolean }) {
  const { c, today, navigate } = useApp();
  const all = useRecommendations();
  const { ids, hide, restore } = useHidden(today);
  const shown = all.filter((item) => !ids.includes(item.id));
  const visible = full ? shown : shown.slice(0, limit);
  return (
    <Col gap={12}>
      <Row>
        <Col flex={1} gap={2}>
          <Caption>{full ? 'Recommendation engine' : 'Recommended for you'}</Caption>
          {full && (
            <Txt size={12} color={c.sub}>
              Ranked from your goals, schedule, habits, focus and learning checks. Nothing changes until
              you act.
            </Txt>
          )}
        </Col>
        {!full && shown.length > limit && (
          <Press label="All recommendations" onPress={() => navigate('Review')}>
            <Row gap={4}>
              <Txt size={12} w={2} color={c.accent}>
                {shown.length - limit} more
              </Txt>
              <ArrowUpRight size={13} color={c.accent} />
            </Row>
          </Press>
        )}
      </Row>
      {visible.map((item, i) => (
        <Item key={item.id} item={item} first={i === 0} hide={() => hide(item.id)} />
      ))}
      {!visible.length && (
        <Txt size={13} color={c.sub}>
          {all.length ? 'All caught up for now.' : 'Nothing urgent. Keep going with your plan.'}
        </Txt>
      )}
      {!!ids.length && (
        <Btn small tone="text" title={`Show ${ids.length} dismissed`} onPress={restore} />
      )}
      <CoachVoice items={visible} intents={full ? ['day', 'start', 'week'] : ['start']} />
    </Col>
  );
}

const stepFor = (target: number) =>
  target <= 10
    ? 1
    : target <= 40
      ? 5
      : target <= 120
        ? 10
        : target <= 400
          ? 25
          : Math.max(50, Math.round(target / 500) * 50);

export function HabitWidget() {
  const { db, day, today, c, change, open, navigate, notify } = useApp();
  const habits = currentHabits(db);
  const days = week(day);
  const done = habits.filter((h) => markFor(db, h, day).met).length;
  const tone = (h: Habit) =>
    h.icon === 'Walk'
      ? c.accent
      : h.icon === 'Read'
        ? c.amber
        : h.icon === 'Breathe'
          ? c.violet
          : c.blue;
  function bump(h: Habit, amount: number) {
    if (day > today) {
      notify('Logs can be added up to today.');
      return;
    }
    change((s) => logHabit(s, h, day, amount));
    notify(`${h.name} · ${amount} ${markFor(db, h, day).unit}`);
  }
  return (
    <Card gap={14}>
      <Row>
        <Col flex={1} gap={2}>
          <Txt size={16} w={3}>
            Daily habits
          </Txt>
          <Txt size={12} color={c.sub}>
            {habits.length
              ? `${done} of ${habits.length} done ${day === today ? 'today' : shortDay(day)}`
              : 'One small practice a day'}
          </Txt>
        </Col>
        <IconBtn
          icon={ArrowUpRight}
          label="Open habit tracker"
          box={30}
          size={16}
          bg={c.wash}
          onPress={() => navigate('Track')}
        />
      </Row>
      {!habits.length && (
        <Btn
          tone="soft"
          title="Add your first habit"
          icon={Plus}
          onPress={() => open({ kind: 'habit' })}
        />
      )}
      {habits.map((h) => {
        const mark = markFor(db, h, day);
        const color = tone(h);
        const streak = habitStreak(db, h, mark.met ? day : shift(day, -1));
        const step = stepFor(mark.usual);
        return (
          <Col key={h.id} gap={7}>
            <Row gap={10}>
              <Press
                label={`Log ${h.name}`}
                onPress={() => open({ kind: 'mark', id: h.id, day })}
                style={styles.flex}
              >
                <Col gap={2}>
                  <Txt w={2} size={14} lines={1}>
                    {h.name}
                  </Txt>
                  <Row gap={6}>
                    <Txt size={12} color={c.sub}>
                      {habitValue(mark.logged ? mark.amount : 0, mark.unit, mark.usual)}/
                      {habitValue(mark.target, mark.unit, mark.usual)}{' '}
                      {habitUnit(mark.unit, mark.usual)}
                    </Txt>
                    {streak >= 2 && (
                      <Row gap={3}>
                        <Flame size={12} color={c.rust} />
                        <Txt size={11} w={2} color={c.rust}>
                          {streak}d
                        </Txt>
                      </Row>
                    )}
                  </Row>
                </Col>
              </Press>
              {!mark.met && (
                <Btn
                  small
                  tone="line"
                  title={`+${step}`}
                  label={`Add ${step} ${mark.unit} to ${h.name}`}
                  onPress={() => bump(h, Math.min(9999999, mark.amount + step))}
                  style={{ minHeight: 30, paddingVertical: 4, paddingHorizontal: 10 }}
                />
              )}
              <Press
                label={mark.met ? `${h.name} complete` : `Complete ${h.name}`}
                onPress={() => (mark.met ? open({ kind: 'mark', id: h.id, day }) : bump(h, mark.usual))}
                style={[
                  styles.center,
                  {
                    width: 30,
                    height: 30,
                    borderRadius: 16,
                    borderWidth: mark.met ? 0 : 1.5,
                    borderColor: c.rule,
                    backgroundColor: mark.met ? color : 'transparent',
                  },
                ]}
              >
                <Check size={15} strokeWidth={2.6} color={mark.met ? c.paper : c.faint} />
              </Press>
            </Row>
            <Row gap={4}>
              {days.map((date) => {
                const past = markFor(db, h, date);
                return (
                  <View
                    key={date}
                    style={{
                      flex: 1,
                      height: 5,
                      borderRadius: 3,
                      backgroundColor: past.met ? color : past.logged ? c.shade : c.wash,
                      opacity: past.met && date !== day ? 0.72 : 1,
                    }}
                  />
                );
              })}
            </Row>
          </Col>
        );
      })}
      {!!habits.length && (
        <Txt size={11} color={c.faint}>
          Last 7 days · filled = target met, tinted = logged below target, pale = not recorded
        </Txt>
      )}
    </Card>
  );
}

export function ClockQuote() {
  const { db, c, mobile } = useApp();
  const [time, setTime] = useState(() => new Date());
  const [offset, next] = useState(0);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const wait = setTimeout(
      () => {
        setTime(new Date());
        interval = setInterval(() => setTime(new Date()), 60000);
      },
      60000 - (Date.now() % 60000) + 50,
    );
    return () => {
      clearTimeout(wait);
      if (interval) clearInterval(interval);
    };
  }, []);
  const day = dateKey(time);
  const seed = Math.floor(new Date(`${day}T12:00:00`).getTime() / 86400000);
  const quote = QUOTES[(((seed + offset) % QUOTES.length) + QUOTES.length) % QUOTES.length];
  const minute = time.getHours() * 60 + time.getMinutes();
  const span = Math.max(1, db.bed - db.wake);
  const fraction = Math.min(1, Math.max(0, (minute - db.wake) / span));
  const status =
    minute < db.wake
      ? `Your day starts at ${clock(db.wake)}`
      : minute >= db.bed
        ? 'Past bedtime · rest well'
        : `${duration(db.bed - minute)} until bedtime`;
  const hours = time.getHours() % 12 || 12;
  return (
    <Card gap={13}>
      <Row style={styles.between}>
        <Caption>{prettyDay(day, { weekday: 'long' })}</Caption>
        <Txt size={12} color={c.sub}>
          {prettyDay(day, { month: 'long', day: 'numeric', year: 'numeric' })}
        </Txt>
      </Row>
      <Row gap={7} style={{ alignItems: 'flex-end' }}>
        <Display size={mobile ? 58 : 66} style={{ letterSpacing: -2 }}>
          {hours}:{String(time.getMinutes()).padStart(2, '0')}
        </Display>
        <Txt size={15} w={2} color={c.sub} style={{ marginBottom: mobile ? 9 : 11 }}>
          {time.getHours() < 12 ? 'AM' : 'PM'}
        </Txt>
      </Row>
      <Col gap={6}>
        <Bar fraction={fraction} color={c.rust} height={4} />
        <Row style={styles.between}>
          <Txt size={12} color={c.sub}>
            {status}
          </Txt>
          <Txt size={12} color={c.faint}>
            {Math.round(fraction * 100)}% of your day
          </Txt>
        </Row>
      </Col>
      <Line />
      <Col gap={9}>
        <Quote size={18} color={c.glow} fill={c.glow} />
        <Display size={21} style={{ lineHeight: 27 }}>
          {quote.text}
        </Display>
        <Row style={styles.between}>
          <Txt size={12} w={2} color={c.sub}>
            — {quote.by}
          </Txt>
          <IconBtn
            icon={RefreshCw}
            label="Next quote"
            size={15}
            box={30}
            onPress={() => next((n) => n + 1)}
          />
        </Row>
      </Col>
    </Card>
  );
}

export function HabitsMini() {
  const { db, today, c, navigate, open } = useApp();
  const habits = currentHabits(db);
  const done = habits.filter((h) => markFor(db, h, today).met).length;
  return (
    <Press
      label="Today's habits"
      onPress={() => (habits.length ? navigate('Track') : open({ kind: 'habit' }))}
      hover={c.wash}
      style={[
        styles.card,
        {
          padding: 14,
          backgroundColor: c.glass,
          borderColor: c.edge,
          boxShadow: c.lift,
          marginBottom: 9,
        },
        gloss(c),
      ]}
    >
      <Row gap={6}>
        <Leaf size={15} color={c.accent} />
        <Txt size={12} w={2} style={styles.flex}>
          Habits today
        </Txt>
        <ArrowUpRight size={13} color={c.faint} />
      </Row>
      <Row style={[styles.between, { marginTop: 8 }]}>
        <Txt size={24} w={3} style={{ fontVariant: ['tabular-nums'] }}>
          {habits.length ? `${done}/${habits.length}` : 'Add'}
        </Txt>
        <Row gap={4} style={{ flexWrap: 'wrap', maxWidth: 92, justifyContent: 'flex-end' }}>
          {habits.slice(0, 8).map((h) => (
            <View
              key={h.id}
              style={{
                width: 9,
                height: 9,
                borderRadius: 5,
                backgroundColor: markFor(db, h, today).met ? c.accent : c.rule,
              }}
            />
          ))}
        </Row>
      </Row>
    </Press>
  );
}
