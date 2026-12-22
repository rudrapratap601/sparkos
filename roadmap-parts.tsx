// Small building blocks shared by the Roadmap tab, its zoomed views, dialogs and the Today card.
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { CalendarClock, Check, Plus } from 'lucide-react-native';
import { key, localDate, type Category, type RoadmapPlan } from './model';
import { paceOf, stepsOf, tintOf, type PaceState } from './roadmap';
import { Btn, Col, IconBtn, Press, Row, Txt, styles, useApp } from './ui';

export type Value = (plan: RoadmapPlan) => number;
export const percent = (n: number) => `${Math.round(n * 100)}%`;
export const paceText: Record<PaceState, string> = {
  upcoming: 'Upcoming',
  'on track': 'On track',
  behind: 'Behind',
  ahead: 'Ahead',
  ended: 'Ended',
  done: 'Done',
  dropped: 'Dropped',
};

export function Dot({ category, size = 9 }: { category?: Category; size?: number }) {
  const { c } = useApp();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size,
        backgroundColor: tintOf(category?.tint, c.night).edge,
      }}
    />
  );
}

export function PaceBadge({ state }: { state: PaceState }) {
  const { c } = useApp();
  const [bg, fg] =
    state === 'behind'
      ? [c.rose, c.red]
      : state === 'ahead'
        ? [c.sky, c.blue]
        : state === 'on track' || state === 'done'
          ? [c.mint, c.accent]
          : [c.wash, c.sub];
  return (
    <View
      style={{ backgroundColor: bg, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 }}
    >
      <Txt size={11} w={2} color={fg}>
        {paceText[state]}
      </Txt>
    </View>
  );
}

export function MiniBar({
  value,
  color,
  width = 64,
}: {
  value: number;
  color: string;
  width?: number;
}) {
  const { c } = useApp();
  return (
    <View
      style={{ width, height: 5, borderRadius: 5, backgroundColor: c.wash, overflow: 'hidden' }}
    >
      <View
        style={{
          width: `${Math.round(value * 100)}%`,
          height: 5,
          borderRadius: 5,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function PlanLine({
  plan,
  value,
  tintEdge,
}: {
  plan: RoadmapPlan;
  value: number;
  tintEdge: string;
}) {
  const { c, open, today } = useApp();
  return (
    <Press label={`Open plan ${plan.title}`} onPress={() => open({ kind: 'plan', id: plan.id })}>
      <Row gap={8}>
        <Txt w={3} size={14} lines={2} style={styles.flex}>
          {plan.title}
        </Txt>
        <MiniBar value={value} color={tintEdge} width={56} />
        <Txt size={12} w={2} color={c.sub}>
          {percent(value)}
        </Txt>
        <PaceBadge state={paceOf(plan, value, today).state} />
      </Row>
    </Press>
  );
}

// Tick items straight from the roadmap; progress everywhere updates at once.
export function Checklist({
  plan,
  indent = 0,
  quickAdd = false,
}: {
  plan: RoadmapPlan;
  indent?: number;
  quickAdd?: boolean;
}) {
  const { c, db, change, open } = useApp();
  const items = stepsOf(db, plan.id);
  const [draft, setDraft] = useState('');
  const toggle = (id: string) =>
    change((s) => ({
      ...s,
      steps: s.steps.map((x) => (x.id === id ? { ...x, done: !x.done } : x)),
    }));
  const add = () => {
    const words = draft.trim();
    if (!words) return;
    change((s) => ({
      ...s,
      steps: [
        ...s.steps,
        {
          id: key(),
          plan: plan.id,
          text: words.slice(0, 300),
          done: false,
          order: Math.max(-1, ...s.steps.filter((x) => x.plan === plan.id).map((x) => x.order)) + 1,
        },
      ],
    }));
    setDraft('');
  };
  return (
    <Col gap={2} style={{ marginLeft: indent }}>
      {items.map((item) => (
        <Row key={item.id} gap={4}>
          <Press
            label={`${item.done ? 'Undo' : 'Complete'} ${item.text}`}
            onPress={() => toggle(item.id)}
            style={styles.flex}
          >
            <Row gap={9} style={{ minHeight: 30 }}>
              <View
                style={[
                  styles.center,
                  {
                    width: 18,
                    height: 18,
                    borderRadius: 6,
                    borderWidth: 1.5,
                    borderColor: item.done ? c.accent : c.faint,
                    backgroundColor: item.done ? c.accent : 'transparent',
                  },
                ]}
              >
                {item.done && <Check size={12} color={c.onSolid} strokeWidth={3} />}
              </View>
              <Txt
                size={13}
                color={item.done ? c.sub : c.ink}
                style={[styles.flex, item.done ? { textDecorationLine: 'line-through' } : null]}
              >
                {item.text}
                {item.day ? (
                  <Txt size={11} color={c.sub}>
                    {`  · ${localDate(item.day).toLocaleDateString('en-US', { weekday: 'short' })}`}
                  </Txt>
                ) : null}
              </Txt>
            </Row>
          </Press>
          <IconBtn
            icon={CalendarClock}
            label={`Plan ${item.text}`}
            size={14}
            box={28}
            onPress={() => open({ kind: 'item', id: item.id })}
          />
        </Row>
      ))}
      {quickAdd && (
        <Row gap={8} style={{ marginTop: 4 }}>
          <TextInput
            accessibilityLabel={`Add an item to ${plan.title}`}
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            placeholder="Add an item"
            placeholderTextColor={c.faint}
            maxLength={300}
            style={{
              flex: 1,
              color: c.ink,
              backgroundColor: c.chip,
              borderWidth: 1,
              borderColor: c.edge,
              borderRadius: 9,
              paddingHorizontal: 11,
              paddingVertical: 8,
              fontSize: 13,
              fontFamily: 'DMRegular',
            }}
          />
          <Btn
            small
            tone="soft"
            icon={Plus}
            title="Add"
            label={`Add item to ${plan.title}`}
            onPress={add}
          />
        </Row>
      )}
    </Col>
  );
}
