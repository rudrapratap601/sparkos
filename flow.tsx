import React, { useEffect, useState, useContext, createContext } from 'react';
import { Platform, View } from 'react-native';
import { useAudioPlayer } from 'expo-audio';
import {
  AudioLines,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CirclePause,
  Headphones,
  Pause,
  Play,
  Shield,
  Timer,
} from 'lucide-react-native';
import { Btn, Card, Col, Field, Heading, Line, Pill, Press, Row, styles, Txt, useApp } from './ui';
import { breakdown, focusStats, netFocus, switchClock } from './insights';
import { complete, elapsed, focusTime, mmss, shift, shortDay, type Breakdown } from './model';
import { Ring } from './ui';
import { readLocal, writeLocal } from './storage';
const preferences = 'spark-os:guard:sites';

const domains = ['Instagram', 'YouTube', 'Reddit', 'Facebook', 'X'];
const Companion = createContext({
  music: false,
  play: () => {},
  guard: [] as string[],
  toggle: (_name: string) => {},
  paired: false,
  blocked: 0,
});
export function SessionTools({ children }: { children: React.ReactNode }) {
  const { db, now } = useApp();
  const timer = db.active;
  const [music, listen] = useState(false);
  const [guard, choose] = useState<string[]>([]);
  const [paired, pair] = useState(false);
  const [blocked, report] = useState(0);
  const player = useAudioPlayer(require('./drift.wav'));
  const running = !!timer && timer.start !== null && elapsed(timer, now) < timer.goalMinutes * 60000;
  useEffect(() => {
    if (!timer) listen(false);
  }, [timer?.id]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    readLocal(preferences)
      .then((saved) => {
        if (active && Array.isArray(saved)) choose(domains.filter((name) => saved.includes(name)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    player.loop = true;
    player.volume = 0.45;
    if (music && running) player.play();
    else player.pause();
    return () => player.pause();
  }, [player, music, running]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    function receive(event: MessageEvent) {
      if (
        event.source !== window ||
        event.origin !== window.location.origin ||
        event.data?.kind !== 'SPARK_GUARD_STATUS'
      )
        return;
      pair(!!event.data.ready);
      report(Number(event.data.count) || 0);
    }
    window.addEventListener('message', receive);
    window.postMessage({ kind: 'SPARK_GUARD_QUERY' }, window.location.origin);
    return () => {
      window.removeEventListener('message', receive);
      window.postMessage({ kind: 'SPARK_GUARD_SET', sites: [], until: 0 }, window.location.origin);
    };
  }, []);
  useEffect(() => {
    if (!paired || Platform.OS !== 'web') return;
    const until =
      timer && timer.start !== null && running
        ? timer.start + timer.goalMinutes * 60000 - timer.banked
        : 0;
    window.postMessage(
      { kind: 'SPARK_GUARD_SET', sites: running ? guard : [], until },
      window.location.origin,
    );
  }, [guard, paired, running, timer?.id, timer?.start, timer?.banked, timer?.goalMinutes]);
  return (
    <Companion.Provider
      value={{
        music,
        play: () => listen((v) => !v),
        guard,
        paired,
        blocked,
        toggle: (name) => {
          const next = guard.includes(name) ? guard.filter((n) => n !== name) : [...guard, name];
          choose(next);
          void writeLocal(preferences, next).catch(() => {});
        },
      }}
    >
      {children}
    </Companion.Provider>
  );
}
function Split({ total, focus }: { total: number; focus: Breakdown }) {
  const { c } = useApp();
  const values = [
    { name: 'Focused', value: netFocus(total, focus), color: c.accent },
    { name: 'Distracted', value: focus.distracted, color: c.amber },
    { name: 'Idle', value: focus.idle, color: c.faint },
  ];
  // Round display units together, so the three labels always add to the displayed total.
  const parts = (units: number) => {
    if (!total) return [0, 0, 0];
    const first = Math.round((units * values[0].value) / total);
    const second = Math.min(units - first, Math.round((units * values[1].value) / total));
    return [first, second, units - first - second];
  };
  const seconds = parts(Math.ceil(total / 1000));
  const percentages = parts(100);
  return (
    <Col gap={10}>
      <Row gap={0} style={{ height: 9, borderRadius: 10, overflow: 'hidden', backgroundColor: c.wash }}>
        {values.map((v) =>
          v.value > 0 ? (
            <View key={v.name} style={{ flex: v.value, height: 9, backgroundColor: v.color }} />
          ) : null,
        )}
      </Row>
      {values.map((v, i) => (
        <Row key={v.name} gap={8}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: v.color }} />
          <Txt size={13} style={styles.flex}>
            {v.name}
          </Txt>
          <Txt size={13} w={2}>
            {mmss(seconds[i] * 1000)}
          </Txt>
          <Txt w={2} color={c.sub} size={12} style={{ width: 38, textAlign: 'right' }}>
            {total ? percentages[i] + '%' : '–'}
          </Txt>
        </Row>
      ))}
    </Col>
  );
}
export function FocusToday() {
  const { db, day, now, open, c } = useApp();
  const [expanded, expand] = useState(false);
  const timer = db.active?.task.day === day ? db.active : null;
  const sessions = db.sessions.filter((s) => s.date === day && s.ms > 0);
  const rows: { ms: number; focus?: Breakdown }[] = [...sessions];
  if (timer) rows.push({ ms: elapsed(timer, now), focus: breakdown(timer, now) });
  const stats = focusStats(rows);
  return (
    <Card gap={13}>
      <Heading title="Focus quality">
        <AudioLines size={20} color={c.accent} />
      </Heading>
      <Row gap={18}>
        <Ring
          size={92}
          fraction={(stats.quality ?? 0) / 100}
          title={stats.quality === null ? '–' : `${stats.quality}%`}
          caption="Quality"
        />
        <Col gap={3} flex={1}>
          <Txt color={c.sub} size={12}>
            Focused time
          </Txt>
          <Txt size={23} w={4}>
            {stats.measured ? focusTime(stats.net) : 'Not rated'}
          </Txt>
          <Txt size={12} color={c.sub}>
            {sessions.length} saved · {timer ? '1 live' : 'no timer'}
          </Txt>
        </Col>
      </Row>
      {timer && (
        <Btn
          tone="soft"
          icon={Timer}
          title="Return to session"
          onPress={() => open({ kind: 'focus' })}
        />
      )}
      <Press label="Focus details" onPress={() => expand(!expanded)}>
        <Row style={styles.between}>
          <Txt color={c.accent} w={2} size={13}>
            {expanded ? 'Hide breakdown' : 'View breakdown'}
          </Txt>
          {expanded ? <ChevronUp size={16} color={c.sub} /> : <ChevronDown size={16} color={c.sub} />}
        </Row>
      </Press>
      {expanded && (
        <>
          <Split total={stats.total} focus={stats} />
          <Txt color={c.sub} size={12}>
            Based on recorded intervals, not device monitoring. Pauses and {stats.unknown} unrated
            sessions are excluded.
          </Txt>
          {sessions.map((s) => (
            <Row key={s.id}>
              <Txt size={13} lines={1} style={styles.flex}>
                {s.title}
              </Txt>
              <Txt w={2} size={13}>
                {s.focus ? `${focusStats([s]).quality}%` : 'Unrated'}
              </Txt>
            </Row>
          ))}
        </>
      )}
    </Card>
  );
}
export function FlowTimer() {
  const { db, now, c, change, open, close } = useApp();
  const { music, play, paired, guard, toggle, blocked } = useContext(Companion);
  const [show, showGuard] = useState(false);
  const timer = db.active!;
  const paused = timer.start === null;
  const limit = timer.goalMinutes * 60000;
  const time = elapsed(timer, now);
  const focus = breakdown(timer, now);
  const result = focusStats([{ ms: time, focus }]);
  const type = timer.detour?.kind;
  function mode(next: Parameters<typeof switchClock>[2]) {
    const stamp = Date.now();
    change((s) => (s.active ? { ...s, active: switchClock(s.active, stamp, next) } : s));
  }
  return (
    <>
      <Col gap={6} style={{ alignItems: 'center' }}>
        <Pill>{timer.method === 'Other' ? 'Focused work' : timer.method}</Pill>
        <Txt size={21} w={3} style={{ textAlign: 'center' }}>
          {timer.task.title}
        </Txt>
        {!!timer.task.step && (
          <Txt color={c.sub} style={{ textAlign: 'center' }}>
            {timer.task.step}
          </Txt>
        )}
      </Col>
      <Col style={{ alignItems: 'center' }} gap={8}>
        <Ring
          size={165}
          fraction={time / limit}
          title={mmss(limit - time)}
          caption={
            paused
              ? 'Paused'
              : time >= limit
                ? 'Time reached'
                : type === 'idle'
                  ? 'Idle'
                  : type
                    ? 'Distracted'
                    : 'Remaining'
          }
        />
        <Txt color={c.sub} size={13}>
          {mmss(result.net)} focused ·{' '}
          {result.quality === null ? 'No score yet' : `${result.quality}% quality`} ·{' '}
          {timer.interruptions} {timer.interruptions === 1 ? 'interruption' : 'interruptions'}
        </Txt>
      </Col>
      <Row>
        <Btn
          title={paused ? 'Resume' : 'Pause'}
          icon={paused ? Play : Pause}
          tone="line"
          style={styles.flex}
          onPress={() => mode(paused ? 'focus' : 'pause')}
        />
        <Btn
          title="Finish"
          icon={CheckCircle2}
          style={styles.flex}
          onPress={() => {
            if (!paused) mode('pause');
            open({ kind: 'finish' });
          }}
        />
      </Row>
      {type ? (
        <Btn
          title={type === 'idle' ? 'End idle time' : 'Back to focus'}
          tone="soft"
          onPress={() => mode('focus')}
        />
      ) : (
        <Row>
          <Btn
            title="Log interruption"
            disabled={paused}
            tone="soft"
            style={styles.flex}
            onPress={() => mode('distracted')}
          />
          <Btn
            title="Idle"
            disabled={paused}
            tone="line"
            icon={CirclePause}
            onPress={() => mode('idle')}
          />
        </Row>
      )}
      <Line />
      <Row>
        <Headphones size={19} color={c.accent} />
        <Col flex={1}>
          <Txt w={3}>Drift · ambient keys</Txt>
          <Txt size={12} color={c.sub}>
            Local loop · {music ? (paused || time >= limit ? 'paused' : 'on') : 'off'}
          </Txt>
        </Col>
        <Btn
          title={music ? 'Mute' : 'Play music'}
          icon={music ? Pause : Play}
          tone="soft"
          small
          onPress={play}
        />
      </Row>
      <Press label="Distraction shield" onPress={() => showGuard(!show)}>
        <Row>
          <Shield size={19} color={c.accent} />
          <Txt w={2} style={styles.flex}>
            Distraction shield
          </Txt>
          <Txt color={c.sub} size={12}>
            {paired ? (blocked ? `${blocked} sites blocked` : 'Connected') : 'Setup'}
          </Txt>
          <ChevronDown size={15} color={c.sub} />
        </Row>
      </Press>
      {show && (
        <Col gap={9}>
          {Platform.OS === 'web' && (
            <>
              <Txt size={13} color={c.sub}>
                {paired
                  ? 'Your choices are remembered in this browser. While paired, new visits are blocked automatically during timers. Close any already open distractions.'
                  : 'On desktop, install the optional SPARK Guard extension and click its icon here to pair. No sites are blocked until paired.'}
              </Txt>
              {paired && (
                <Row gap={7} style={{ flexWrap: 'wrap' }}>
                  {domains.map((d) => (
                    <Btn
                      small
                      key={d}
                      title={d}
                      tone={guard.includes(d) ? 'primary' : 'line'}
                      onPress={() => toggle(d)}
                    />
                  ))}
                </Row>
              )}
            </>
          )}
          <Txt size={13} color={c.sub}>
            For Android apps, use Settings → Digital Wellbeing → Focus mode. SPARK cannot silence other
            apps from a browser.
          </Txt>
        </Col>
      )}
      <Btn title="Minimise timer" tone="text" onPress={close} />
    </>
  );
}
function parseDuration(value: string) {
  if (!/^\d{1,6}:[0-5]\d$/.test(value)) return -1;
  const [m, s] = value.split(':').map(Number);
  return (m * 60 + s) * 1000;
}
export function FlowSummary() {
  const { db, change, open, close, notify, now, c } = useApp();
  const timer = db.active!;
  const total = elapsed(timer, now);
  const raw = breakdown(timer, now);
  const [question, setQuestion] = useState(timer.question);
  const [discard, ask] = useState(false);
  const [choice, choose] = useState<'accurate' | 'adjusted'>();
  const [d, setD] = useState(mmss(Math.floor(raw.distracted / 1000) * 1000));
  const [i, setI] = useState(mmss(Math.floor(raw.idle / 1000) * 1000));
  const focus: Breakdown =
    choice === 'adjusted'
      ? { distracted: parseDuration(d), idle: parseDuration(i), feedback: choice }
      : { ...raw, feedback: choice };
  const valid = focus.distracted >= 0 && focus.idle >= 0 && focus.distracted + focus.idle <= total;
  const q = valid ? focusStats([{ ms: total, focus }]).quality : null;
  function finish(done: boolean) {
    if (!valid) return;
    change((s) => complete(s, timer.id, Date.now(), done, question, focus));
    close();
    notify(
      question.trim()
        ? `Session saved · check on ${shortDay(shift(timer.task.day, 1))}`
        : 'Focus saved',
    );
  }
  return (
    <>
      <Row gap={16}>
        <Ring
          size={90}
          fraction={(q ?? 0) / 100}
          title={q === null ? '–' : `${q}%`}
          caption="Quality"
        />
        <Col flex={1} gap={6}>
          <Txt w={3} size={18}>
            {timer.task.title}
          </Txt>
          <Txt color={c.sub} size={13}>
            {mmss(total)} tracked · pauses excluded
          </Txt>
        </Col>
      </Row>
      {valid && <Split total={total} focus={focus} />}
      <Col gap={4}>
        <Txt w={2}>Was focus assessed accurately?</Txt>
        <Txt size={12} color={c.sub}>
          Estimated from the intervals you marked, not screen activity.
        </Txt>
      </Col>
      <Row>
        <Btn
          title="Looks right"
          small
          tone={choice === 'accurate' ? 'soft' : 'line'}
          onPress={() => choose('accurate')}
        />
        <Btn
          title="Adjust time"
          small
          tone={choice === 'adjusted' ? 'soft' : 'line'}
          onPress={() => choose('adjusted')}
        />
      </Row>
      {choice === 'adjusted' && (
        <Row>
          <Col flex={1}>
            <Field label="Distracted · mm:ss" value={d} onChangeText={setD} />
          </Col>
          <Col flex={1}>
            <Field label="Idle · mm:ss" value={i} onChangeText={setI} />
          </Col>
        </Row>
      )}
      {!valid && (
        <Txt color={c.red}>
          Use minutes:seconds. The combined times cannot exceed your tracked session.
        </Txt>
      )}
      {timer.method !== 'Other' && (
        <Field
          label="Tomorrow’s question"
          multiline
          value={question}
          onChangeText={setQuestion}
          hint="Clear to skip the follow-up. The timer score does not count as mastery."
        />
      )}
      <Btn title="Save & complete task" disabled={!valid} onPress={() => finish(true)} />
      <Btn title="Save effort only" tone="line" disabled={!valid} onPress={() => finish(false)} />
      <Row style={styles.between}>
        <Btn title="Back to timer" small tone="text" onPress={() => open({ kind: 'focus' })} />
        <Btn
          title={discard ? 'Confirm discard' : 'Discard'}
          tone="danger"
          small
          onPress={() => {
            if (!discard) {
              ask(true);
              return;
            }
            change((s) => ({ ...s, active: null }));
            close();
            notify('Session discarded');
          }}
        />
      </Row>
    </>
  );
}
