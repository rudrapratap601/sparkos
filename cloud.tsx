import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { Cloud, CloudOff, RefreshCw, History, LogOut, Sparkles } from 'lucide-react-native';
import { Btn, Choices, Col, Heading, Line, Pill, Row, Txt, light, styles, useApp } from './ui';
import { Splash } from './splash';
import { dateKey, sample, type Workspace } from './model';
import { load, save, readLocal, writeLocal } from './storage';
import {
  blank,
  cloudData,
  equal,
  mergeData,
  readCache,
  unpack,
  upgrade,
  type Prefer,
  type Replica,
  type Snapshot,
} from './sync';

declare const process: { env: { EXPO_PUBLIC_SPARK_API_URL?: string } };
const web = Platform.OS === 'web';
const apiOrigin = (process.env.EXPO_PUBLIC_SPARK_API_URL || '').trim().replace(/\/$/, '');
// The web app always talks to its own Vercel origin, so the session cookie stays first-party.
const endpoint = web
  ? '/api/spark'
  : /^https:\/\/[^\s/]+$/.test(apiOrigin)
    ? `${apiOrigin}/api/spark`
    : '';
const origin = web && typeof window !== 'undefined' ? window.location.origin : apiOrigin;
const loopback =
  web &&
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const TOKEN = 'spark-os.session';
const MARK = 'spark-os:last-account:v2';
const IDLE = 4 * 60 * 1000;

export class CloudError extends Error {
  constructor(
    message: string,
    public status = 0,
    public data: any = null,
  ) {
    super(message);
  }
}
export type Me = { account: string; email: string; ai: boolean };
export type CoachItem = { title: string; reason: string; evidence: string };
async function call<T>(op: string, body: Record<string, unknown> = {}, wait = 18000): Promise<T> {
  if (!endpoint) throw new CloudError('Setup required', 503);
  const token = web ? null : await SecureStore.getItemAsync(TOKEN);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), wait);
  let response: Response;
  let data: any = null;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'same-origin',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-spark': '1',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ ...body, op }),
    });
    try {
      data = await response.json();
    } catch {}
  } catch {
    throw new CloudError('Offline · retrying');
  } finally {
    clearTimeout(timer);
  }
  if (response.ok && data) return data as T;
  const status = response.status;
  const message =
    status === 401
      ? op === 'login'
        ? data?.error || 'Email or password is incorrect.'
        : 'Sign in again'
      : status === 503
        ? 'Setup required'
        : !data
          ? 'No SPARK API'
          : status === 400
            ? 'Check sync data'
            : status >= 500 && status !== 502 && status !== 504
              ? 'Server error · retrying'
              : data.error || 'Offline · retrying';
  throw new CloudError(message, status, data);
}
export type Boot = {
  initial: Replica;
  scope: string;
  me?: Me;
  expire?: (note: string) => void;
  signedOut?: () => void;
};
function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: light.base }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 18,
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 425,
            backgroundColor: light.paper,
            borderRadius: 24,
            overflow: 'hidden',
            borderColor: light.rule,
            borderWidth: 1,
          }}
        >
          <Image
            source={require('./horizon.png')}
            style={{ width: '100%', height: 138 }}
            resizeMode="cover"
          />
          <View style={{ padding: 24, gap: 15 }}>
            <Text style={{ fontFamily: 'DMBold', color: light.rust, letterSpacing: 2, fontSize: 13 }}>
              SPARK OS
            </Text>
            <Text style={{ fontFamily: 'Instrument', fontSize: 36, color: light.ink }}>{title}</Text>
            {children}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const copy = { fontFamily: 'DMRegular', fontSize: 14, lineHeight: 21, color: light.sub };
function Action({
  title,
  onPress,
  busy,
  quiet,
}: {
  title: string;
  onPress: () => void;
  busy?: boolean;
  quiet?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => ({
        padding: 14,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: quiet ? light.wash : light.solid,
        opacity: busy ? 0.6 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ fontFamily: 'DMBold', color: quiet ? light.ink : light.onSolid, fontSize: 15 }}>
        {title}
      </Text>
    </Pressable>
  );
}
function Login({ note, onDone }: { note?: string; onDone: (me: Me) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, show] = useState('');
  async function submit() {
    if (busy || !password || !email.trim()) return;
    show('');
    setBusy(true);
    try {
      const me = await call<Me & { token?: string }>('login', {
        email: email.trim(),
        password,
        bearer: !web,
        device: web ? 'browser' : 'android',
      });
      if (!web && me.token) await SecureStore.setItemAsync(TOKEN, me.token);
      setPassword('');
      onDone({ account: me.account, email: me.email, ai: me.ai });
    } catch (error) {
      show(
        error instanceof CloudError && error.status
          ? error.message
          : 'Cannot reach SPARK. Connect to the internet and try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  const field = {
    fontFamily: 'DMRegular',
    fontSize: 16,
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: light.rule,
    borderRadius: 13,
    backgroundColor: light.base,
    color: light.ink,
  };
  return (
    <Shell title="Welcome back">
      <Text style={copy}>
        {note || 'Sign in to your private workspace. Use a trusted device for offline access.'}
      </Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        placeholder="Email address"
        placeholderTextColor={light.sub}
        accessibilityLabel="Email address"
        style={field}
        autoComplete="email"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="Password"
        placeholderTextColor={light.sub}
        accessibilityLabel="Password"
        style={field}
        autoComplete="current-password"
        autoCapitalize="none"
        secureTextEntry
        onSubmitEditing={submit}
      />
      {!!message && (
        <Text accessibilityRole="alert" style={[copy, { color: light.red }]}>
          {message}
        </Text>
      )}
      <Action title={busy ? 'Signing in…' : 'Sign in'} onPress={submit} busy={busy} />
      <Text style={copy}>Owner access only · No public registration</Text>
    </Shell>
  );
}
function Notice({
  title,
  note,
  retry,
  missing,
}: {
  title: string;
  note: string;
  retry: () => void;
  missing?: string[];
}) {
  return (
    <Shell title={title}>
      <Text style={copy}>{note}</Text>
      {!!missing?.length && (
        <Text style={[copy, { color: light.ink, fontFamily: 'DMSemi' }]}>
          Missing: {missing.join(', ')}
        </Text>
      )}
      <Action title="Try again" onPress={retry} />
    </Shell>
  );
}
type GateState =
  | { kind: 'checking' }
  | { kind: 'demo' }
  | { kind: 'login'; note?: string }
  | { kind: 'setup'; missing: string[]; note?: string }
  | { kind: 'error'; note: string }
  | { kind: 'open'; me: Me };
export function Gate({ component: Component }: { component: React.ComponentType<Boot> }) {
  const [state, set] = useState<GateState>({ kind: 'checking' });
  const [workspace, ready] = useState<Boot | null>(null);
  const [attempt, retry] = useState(0);
  const expire = useCallback((note: string) => {
    ready(null);
    set({ kind: 'login', note });
  }, []);
  const signedOut = useCallback(() => {
    ready(null);
    set({ kind: 'login' });
  }, []);
  useEffect(() => {
    let alive = true;
    set({ kind: 'checking' });
    (async () => {
      if (!endpoint) {
        set(
          !web && __DEV__
            ? { kind: 'demo' }
            : {
                kind: 'setup',
                missing: ['EXPO_PUBLIC_SPARK_API_URL'],
                note: 'Build this app with your Vercel address.',
              },
        );
        return;
      }
      if (!web && !(await SecureStore.getItemAsync(TOKEN))) {
        if (alive) set({ kind: 'login' });
        return;
      }
      try {
        const me = await call<Me>('session', {}, 9000);
        if (alive) set({ kind: 'open', me });
      } catch (reason) {
        if (!alive) return;
        const error = reason instanceof CloudError ? reason : new CloudError('Offline · retrying');
        if (error.status === 401) set({ kind: 'login' });
        else if (error.status && !error.data && loopback) set({ kind: 'demo' });
        else if (error.status === 503)
          set({
            kind: 'setup',
            missing: Array.isArray(error.data?.setup) ? error.data.setup : [],
            note: 'Add the missing values in Vercel → Settings → Environment Variables, then redeploy.',
          });
        else if (error.status && !error.data)
          set({
            kind: 'setup',
            missing: [],
            note: 'No SPARK API answered at /api/spark. Deploy the full repository, including the api and server folders.',
          });
        else if (!error.status) {
          const mark = (await readLocal(MARK).catch(() => null)) as Partial<
            Me & { origin: string }
          > | null;
          if (!alive) return;
          if (mark?.account && mark.origin === origin)
            set({ kind: 'open', me: { account: mark.account, email: mark.email ?? '', ai: false } });
          else if (loopback) set({ kind: 'demo' });
          else set({ kind: 'login', note: 'You are offline. Connect once to sign in on this device.' });
        } else set({ kind: 'error', note: error.message });
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt]);
  useEffect(() => {
    let alive = true;
    ready(null);
    if (state.kind === 'demo')
      load()
        .then((stored) => {
          const value = upgrade(stored) as Workspace | undefined;
          if (value && value.version !== 3) throw new Error('Workspace version');
          if (alive)
            ready({
              scope: '',
              initial: { db: value ?? sample(dateKey()), base: blank(), revision: 0 },
            });
        })
        .catch(
          () =>
            alive &&
            set({ kind: 'error', note: 'Could not open local storage. Nothing was overwritten.' }),
        );
    if (state.kind === 'open') {
      const scope = `spark-os:account:v2:${origin}:${state.me.account}`;
      (async () => {
        await writeLocal(MARK, { account: state.me.account, email: state.me.email, origin });
        const cached = await readLocal(scope);
        if (cached !== undefined && cached !== null) return readCache(cached);
        const first = await call<{ revision: number; payload: unknown }>('pull', { known: -1 });
        return unpack(first.revision, first.payload);
      })()
        .then((initial) => alive && ready({ scope, initial, me: state.me, expire, signedOut }))
        .catch((reason) => {
          if (!alive) return;
          if (reason instanceof CloudError && reason.status === 401) set({ kind: 'login' });
          else
            set({
              kind: 'error',
              note:
                reason instanceof CloudError
                  ? reason.status
                    ? reason.message
                    : 'Your first sign-in on this device needs internet.'
                  : 'Could not open the saved workspace. Local data was not replaced.',
            });
        });
    }
    return () => {
      alive = false;
    };
  }, [state, expire, signedOut]);
  if (state.kind === 'login')
    return <Login note={state.note} onDone={(me) => set({ kind: 'open', me })} />;
  if (state.kind === 'setup')
    return (
      <Notice
        title="Setup required"
        note={state.note ?? 'Finish the Vercel setup, then redeploy.'}
        missing={state.missing}
        retry={() => retry((n) => n + 1)}
      />
    );
  if (state.kind === 'error')
    return <Notice title="Workspace unavailable" note={state.note} retry={() => retry((n) => n + 1)} />;
  if (workspace) return <Component key={workspace.scope || 'demo'} {...workspace} />;
  // Session check and workspace load keep the logo loader on screen.
  return <Splash />;
}

type Conflict = { revision: number; labels: string[]; source: Replica };
type Link = {
  status: string;
  conflicts: string[];
  revision: number;
  pending: boolean;
  available: boolean;
  ai: boolean;
  aiConsent: boolean;
  allowAi: (value: boolean) => void;
  coach: (intent: 'day' | 'start' | 'week', items: CoachItem[], name: string) => Promise<string>;
  suggest: (input: {
    kind: 'periods' | 'items';
    title: string;
    outcome: string;
    parent?: string;
    periods?: string[];
  }) => Promise<string[]>;
  sync: (prefer?: Prefer) => Promise<void>;
  history: () => Promise<Snapshot[]>;
  backup: () => Promise<void>;
  restore: (id: number) => Promise<void>;
  logout: (everywhere?: boolean) => Promise<void>;
};
export const LinkContext = createContext<Link | null>(null);
export const useLink = () => useContext(LinkContext);
export function useWorkspace({ initial, scope, me, expire, signedOut }: Boot, editorOpen: boolean) {
  const [ai, setAi] = useState(!!me?.ai);
  const checkedAi = useRef(!!me?.ai);
  const [aiConsent, setConsent] = useState(false);
  const lastActive = useRef(Date.now());
  useEffect(() => {
    if (!scope) return;
    let alive = true;
    readLocal(`${scope}:ai-consent`)
      .then((value) => alive && setConsent(value === true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scope]);
  const [data, render] = useState(initial);
  const current = useRef(initial);
  const [saveError, failed] = useState(false);
  const [status, report] = useState('Connecting…');
  const [working, mark] = useState(false);
  const running = useRef(false);
  const active = useRef(true);
  const editing = useRef(editorOpen);
  editing.current = editorOpen;
  const [conflict, ask] = useState<Conflict | null>(null);
  const conflictRef = useRef<Conflict | null>(null);
  const writes = useRef(Promise.resolve());
  const update = useCallback((value: Replica) => {
    current.current = value;
    render(value);
  }, []);
  const change = useCallback(
    (fn: (s: Workspace) => Workspace) => {
      const old = current.current;
      const db = fn(old.db);
      if (old.db !== db) update({ ...old, db });
    },
    [update],
  );
  useEffect(() => {
    let alive = true;
    writes.current = writes.current
      .then(() => (scope ? writeLocal(scope, data) : save(data.db)))
      .then(() => {
        if (alive) failed(false);
      })
      .catch(() => {
        if (alive) failed(true);
      });
    return () => {
      alive = false;
    };
  }, [scope, data]);
  const pending = React.useMemo(() => {
    if (!scope) return false;
    try {
      return !equal(cloudData(data.db), data.base);
    } catch {
      return true;
    }
  }, [data, scope]);
  const sync = useCallback(
    async (prefer?: Prefer) => {
      if (!scope || !active.current || running.current || editing.current) return;
      const captured = current.current;
      const awaiting = conflictRef.current;
      if (awaiting && !prefer && captured === awaiting.source) return;
      running.current = true;
      mark(true);
      try {
        const mine = cloudData(captured.db);
        const other = await call<{ revision: number; payload: unknown }>('pull', {
          known: captured.revision,
        });
        if (!active.current || current.current !== captured || editing.current) return;
        if (!Number.isSafeInteger(other.revision) || other.revision < captured.revision)
          throw new CloudError('Check database revision');
        let outbound = mine;
        let revision = captured.revision;
        let base = captured.base;
        if (other.revision !== revision) {
          const incoming = unpack(other.revision, other.payload);
          const choice =
            awaiting?.revision === other.revision && awaiting.source === captured ? prefer : undefined;
          const { doc, conflicts } = mergeData(base, mine, incoming.base, choice);
          if (conflicts.length && !choice) {
            const info = { revision: other.revision, labels: conflicts, source: captured };
            conflictRef.current = info;
            ask(info);
            report('Review changes');
            return;
          }
          base = incoming.base;
          revision = other.revision;
          outbound = doc;
          update({ db: { ...doc, reflections: captured.db.reflections }, base, revision });
        }
        conflictRef.current = null;
        ask(null);
        if (!equal(outbound, base)) {
          const result = await call<{ revision: number; conflict: boolean }>('push', {
            revision,
            payload: outbound,
          });
          if (!active.current) return;
          if (result.conflict) {
            report('Retrying sync');
            return;
          }
          if (result.revision !== revision + 1) throw new CloudError('Check database revision');
          // A slow push can finish after more local edits. Only acknowledge exactly what was sent.
          update({ ...current.current, base: outbound, revision: result.revision });
        }
        report('Synced');
        if (!checkedAi.current) {
          checkedAi.current = true;
          call<Me>('session')
            .then((fresh) => active.current && setAi(fresh.ai))
            .catch(() => {
              checkedAi.current = false;
            });
        }
      } catch (reason) {
        if (reason instanceof CloudError && reason.status === 401) {
          await writes.current;
          expire?.('Your session ended. Sign in again — changes saved on this device sync afterwards.');
          return;
        }
        report(
          reason instanceof CloudError
            ? reason.message
            : reason instanceof Error && reason.name === 'ZodError'
              ? 'Check data format'
              : 'Offline · retrying',
        );
      } finally {
        running.current = false;
        mark(false);
      }
    },
    [scope, update],
  );
  useEffect(() => {
    active.current = true;
    if (!scope) return;
    // Neon free compute stays asleep while you are away: poll only while visible and recently used.
    const visible = () =>
      AppState.currentState !== 'background' && (Platform.OS !== 'web' || !document.hidden);
    const refresh = () => {
      if (visible()) void sync();
    };
    const tick = () => {
      if (visible() && Date.now() - lastActive.current < IDLE) void sync();
    };
    const touched = () => {
      const idle = Date.now() - lastActive.current > IDLE;
      lastActive.current = Date.now();
      if (idle) refresh();
    };
    const off = () => report('Offline · retrying');
    const interval = setInterval(tick, 45000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        lastActive.current = Date.now();
        refresh();
      }
    });
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    if (Platform.OS === 'web') {
      window.addEventListener('online', refresh);
      window.addEventListener('offline', off);
      document.addEventListener('visibilitychange', refresh);
      for (const name of events) window.addEventListener(name, touched, { passive: true });
    }
    refresh();
    return () => {
      active.current = false;
      clearInterval(interval);
      subscription.remove();
      if (Platform.OS === 'web') {
        window.removeEventListener('online', refresh);
        window.removeEventListener('offline', off);
        document.removeEventListener('visibilitychange', refresh);
        for (const name of events) window.removeEventListener(name, touched);
      }
    };
  }, [scope, sync]);
  useEffect(() => {
    if (!scope || editorOpen || !pending) return;
    const wait = setTimeout(() => void sync(), 1200);
    return () => clearTimeout(wait);
  }, [data, scope, sync, pending, editorOpen]);
  async function point(restoreId?: number) {
    if (running.current || conflictRef.current || pending || current.current !== data || !data.revision)
      throw new CloudError('Sync your changes first.');
    const before = current.current;
    running.current = true;
    mark(true);
    try {
      if (restoreId === undefined) {
        const { ok } = await call<{ ok: boolean }>('backup', { revision: before.revision });
        if (!ok) throw new CloudError('Account changed. Sync and try again.');
      } else {
        if (before.db.active) throw new CloudError('Finish your timer before restoring.');
        const result = await call<{ revision: number; payload: unknown; conflict: boolean }>(
          'restore',
          {
            id: restoreId,
            revision: before.revision,
          },
        );
        if (result.conflict) throw new CloudError('Account changed. Sync and review before restoring.');
        if (current.current !== before || !active.current)
          throw new CloudError('Restore reached the account. Sync to review newer edits.');
        update(unpack(result.revision, result.payload, before.db.reflections));
      }
      report('Synced');
    } finally {
      running.current = false;
      mark(false);
    }
  }
  const link: Link | null = scope
    ? {
        revision: data.revision,
        pending,
        available: !working && !pending && !conflict && !!data.revision && !saveError,
        status: status === 'Synced' && pending ? 'Changes pending' : status,
        conflicts: conflict?.labels ?? [],
        sync,
        backup: () => point(),
        history: async () => (await call<{ items: Snapshot[] }>('backups')).items,
        ai,
        aiConsent,
        allowAi: (value) => {
          setConsent(value);
          void writeLocal(`${scope}:ai-consent`, value).catch(() => {});
        },
        coach: async (intent, items, name) =>
          (await call<{ text: string }>('coach', { intent, items, name }, 22000)).text,
        suggest: async (input) =>
          (await call<{ items: string[] }>('suggest', input, 22000)).items,
        restore: (id) => point(id),
        logout: async (everywhere = false) => {
          await writes.current;
          try {
            await call(everywhere ? 'logout-all' : 'logout');
          } catch (error) {
            if (!(error instanceof CloudError && error.status === 401))
              throw new CloudError('Connect to the internet to sign out.');
          }
          if (!web) await SecureStore.deleteItemAsync(TOKEN);
          await writeLocal(MARK, null);
          signedOut?.();
        },
      }
    : null;
  return { db: data.db, change, saveError, link };
}

export function SyncSettings() {
  const link = useLink();
  const { c, db, close, notify } = useApp();
  const [list, show] = useState<Snapshot[] | null>(null);
  const [message, warn] = useState('');
  const [selected, select] = useState<number | null>(null);
  const [logout, ask] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!link) return null;
  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    warn('');
    try {
      await fn();
    } catch (error) {
      warn(
        error instanceof CloudError ? error.message : 'Could not reach your account. Sync and retry.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Col gap={12}>
      <Heading title="Private account">
        <Pill icon={link.status.startsWith('Offline') ? CloudOff : Cloud}>{link.status}</Pill>
      </Heading>
      <Txt size={13} color={c.sub}>
        Neon Postgres via Vercel · revision {link.revision}. Changes sync after edits and about every 45
        seconds while you are using SPARK. This device keeps an offline copy. Reflections stay here
        unless you opt in for that date.
      </Txt>
      {link.conflicts.length > 0 ? (
        <Col gap={10} style={{ padding: 14, backgroundColor: c.peach, borderRadius: 14 }}>
          <Txt w={3}>Edited in two places</Txt>
          <Txt size={13}>
            Choose which version to keep for: {[...new Set(link.conflicts)].join(', ')}. Other entries
            are merged. Check both devices before choosing.
          </Txt>
          <Btn
            title="Keep this device"
            disabled={busy}
            onPress={() => run(() => link.sync('device'))}
          />
          <Btn
            title="Use account version"
            tone="line"
            disabled={busy}
            onPress={() => run(() => link.sync('account'))}
          />
        </Col>
      ) : (
        <Btn
          title="Sync now"
          icon={RefreshCw}
          tone="soft"
          disabled={busy}
          onPress={() => run(() => link.sync())}
        />
      )}
      <Line />
      <Heading title="Backup & recovery" />
      <Txt size={13} color={c.sub}>
        Up to 30 restore points in the same database, including one on the first sync change each UTC
        day. Notes and running timers are excluded. Export a separate file periodically.
      </Txt>
      <Btn
        title="Create restore point"
        icon={Cloud}
        tone="line"
        disabled={!link.available || busy}
        onPress={() =>
          run(async () => {
            await link.backup();
            show(await link.history());
            notify('Restore point created');
          })
        }
      />
      <Btn
        title={list ? 'Hide restore points' : 'View restore points'}
        icon={History}
        tone="line"
        disabled={busy}
        onPress={() =>
          run(async () => {
            show(list ? null : await link.history());
            select(null);
          })
        }
      />
      {list?.length === 0 && <Txt color={c.sub}>No restore points yet. Sync a change to begin.</Txt>}
      {list?.map((item) => (
        <Col key={item.id} gap={9} style={{ padding: 12, backgroundColor: c.wash, borderRadius: 13 }}>
          <Txt size={14} w={3}>
            {new Date(item.saved_at).toLocaleString()}
          </Txt>
          <Txt size={13} color={c.sub}>
            {item.reason} · v{item.revision} · {item.goals} goals · {item.activities} activities
          </Txt>
          {selected === item.id && (
            <Txt size={13}>
              Replace the synced workspace on all devices? We’ll save a restore point first and keep
              your current notes. Sync every device first.
            </Txt>
          )}
          <Row>
            <Btn
              small
              title={selected === item.id ? 'Confirm restore' : 'Restore'}
              tone={selected === item.id ? 'danger' : 'line'}
              disabled={busy || !link.available || !!db.active}
              onPress={() => {
                if (selected !== item.id) {
                  select(item.id);
                  return;
                }
                void run(async () => {
                  await link.restore(item.id);
                  close();
                  notify('Workspace restored · notes unchanged');
                });
              }}
            />
            {selected === item.id && (
              <Btn small tone="text" title="Cancel" onPress={() => select(null)} />
            )}
          </Row>
        </Col>
      ))}
      {link.ai && (
        <>
          <Line />
          <Heading title="AI coach wording">
            <Sparkles size={17} color={c.accent} />
          </Heading>
          <Txt size={13} color={c.sub}>
            Optional. When you ask for a summary, SPARK sends the visible recommendation titles and
            reasons — which can include goal, habit, activity and roadmap plan names — plus your
            greeting name to Groq through your Vercel server. When you ask Roadmap for suggestions, it
            sends only that plan's title and outcome, the title of the plan above it and the period
            names. Reflections, notes, emails and raw history are never sent. Rule-based suggestions
            work without it.
          </Txt>
          <Choices
            options={['Off', 'Allow on this device'] as const}
            value={link.aiConsent ? 'Allow on this device' : 'Off'}
            onPick={(choice) => link.allowAi(choice !== 'Off')}
          />
        </>
      )}
      {!!message && <Txt color={c.red}>{message}</Txt>}
      {logout && (
        <Txt size={13} color={c.sub}>
          This signs out here, not on your other devices. Private notes and cached changes remain on
          this device for your next login.{link.pending ? ' You have unsynced changes.' : ''}
        </Txt>
      )}
      <Btn
        tone="text"
        icon={LogOut}
        title={logout ? 'Confirm sign out' : 'Sign out'}
        disabled={busy}
        onPress={() => (logout ? run(() => link.logout()) : ask(true))}
      />
      <Btn
        tone="text"
        title="Sign out on all devices"
        disabled={busy}
        onPress={() => run(() => link.logout(true))}
      />
      <Line />
    </Col>
  );
}
