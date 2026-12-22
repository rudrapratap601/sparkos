// "How long did you work on it?" — asked when you tick an activity while timing in StudyOS.
// Logs the minutes as a study session for the activity's goal (and roadmap item), then marks
// it done; or logs the time and leaves it open.
import React, { useState } from 'react';
import { Check } from 'lucide-react-native';
import { duration, logSession } from './model';
import { Btn, Caption, Field, Press, Row, Txt, useApp, type Dialog } from './ui';

const whole = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 720;

export function LogTime({ id }: Dialog) {
  const { db, c, today, change, close, notify, open } = useApp();
  const task = db.tasks.find((t) => t.id === id);
  const [minutes, setMinutes] = useState(String(task?.minutes ?? 30));
  const [error, setError] = useState('');
  if (!task) return <Txt color={c.sub}>This activity no longer exists.</Txt>;
  const goal = db.goals.find((g) => g.id === task.goal);
  const item = db.steps.find((s) => s.id === task.item);
  const earlier = db.sessions
    .filter((s) => s.task === task.id)
    .reduce((n, s) => n + Math.round(s.ms / 60000), 0);
  const options = [...new Set([task.minutes, 30, 45, 60, 90, 120])]
    .filter((m) => m >= 1 && m <= 720)
    .sort((a, b) => a - b);
  const amount = whole(minutes) ? Number(minutes) : 0;
  const save = (complete: boolean) => {
    if (!amount) return setError('Enter the minutes you worked, from 1 to 720.');
    change((s) =>
      logSession(s, {
        day: task.day <= today ? task.day : today,
        task,
        title: task.title,
        goal: task.goal,
        minutes: amount,
        method: 'Other',
        question: '',
        done: complete,
      }),
    );
    close();
    notify(
      complete ? `Done · ${duration(amount)} logged` : `${duration(amount)} logged · still open`,
    );
  };
  const doneOnly = () => {
    change((s) => ({
      ...s,
      tasks: s.tasks.map((t) => (t.id === task.id ? { ...t, done: true } : t)),
    }));
    close();
    notify('Done · no time logged');
  };
  return (
    <>
      <Txt size={17} w={3}>
        {task.title}
      </Txt>
      <Txt size={12} color={c.sub}>
        {goal ? `Goal · ${goal.name}` : 'Responsibility'}
        {item ? ` · Roadmap: ${item.text}` : ''} · {duration(task.minutes)} planned
        {earlier ? ` · ${duration(earlier)} logged already` : ''}
      </Txt>
      <Caption>How long did you work on it?</Caption>
      <Row gap={7} style={{ flexWrap: 'wrap' }}>
        {options.map((m) => {
          const selected = amount === m;
          const label = `${duration(m)}${m === task.minutes ? ' · planned' : ''}`;
          return (
            <Press
              key={m}
              label={label}
              onPress={() => {
                setMinutes(String(m));
                setError('');
              }}
              style={{
                paddingHorizontal: 13,
                paddingVertical: 10,
                borderRadius: 11,
                borderWidth: 1,
                borderColor: selected ? c.accent : c.edge,
                backgroundColor: selected ? c.mint : c.chip,
              }}
            >
              <Txt size={13} w={2} color={selected ? c.accent : c.sub}>
                {label}
              </Txt>
            </Press>
          );
        })}
      </Row>
      <Field
        label="Minutes worked"
        value={minutes}
        keyboardType="number-pad"
        maxLength={3}
        onChangeText={(text) => {
          setMinutes(text.replace(/\D/g, ''));
          setError('');
        }}
        hint={amount >= 60 ? duration(amount) : undefined}
      />
      {!!error && (
        <Txt size={13} color={c.red}>
          {error}
        </Txt>
      )}
      {!task.done && (
        <Btn
          icon={Check}
          title={amount ? `Done · log ${duration(amount)}` : 'Done · log time'}
          onPress={() => save(true)}
        />
      )}
      <Btn
        tone="line"
        title={task.done ? 'Log this time' : 'Log time, keep it open'}
        onPress={() => save(false)}
      />
      {!task.done && <Btn tone="text" title="Done without logging time" onPress={doneOnly} />}
      <Btn
        tone="text"
        title="More options"
        label="More options: distractions and a question for tomorrow"
        onPress={() => open({ kind: 'log', id: task.id })}
      />
      <Txt size={12} color={c.faint}>
        Logged time counts as study time for its goal and roadmap item. It does not prove mastery;
        next-day checks do that.
      </Txt>
    </>
  );
}
