import { useState } from 'react';
import { Platform } from 'react-native';
import { archive, readArchive, type Portable } from './sync';
import { dateKey, type Workspace } from './model';
import { Btn, Col, Heading, Line, Txt, useApp } from './ui';

function download(s: Workspace) {
  const data = archive.parse({ format: 'SPARK-PORTABLE-1', workspace: s });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const uri = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = uri;
  anchor.download = `SPARK-${dateKey()}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(uri), 5000);
}

export default function Transfer() {
  const { db, change, c, setDay, navigate, close, notify, setPin } = useApp();
  const [incoming, preview] = useState<Portable | null>(null);
  const [message, error] = useState('');
  const [confirmed, confirm] = useState(false);
  if (Platform.OS !== 'web') return null;
  function save() {
    try {
      download(db);
      error('');
    } catch {
      error('Could not prepare the download. Your local workspace is unchanged.');
    }
  }
  function choose() {
    preview(null);
    confirm(false);
    error('');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 20 * 1024 * 1024) {
        error('This file is larger than the 20 MB import limit.');
        return;
      }
      try {
        const parsed = readArchive(JSON.parse(await file.text()));
        preview(parsed.workspace);
      } catch {
        error('Not a valid SPARK workspace export. Nothing was changed.');
      }
    };
    input.click();
  }
  function accept() {
    if (!incoming || db.active) return;
    if (!confirmed) {
      confirm(true);
      return;
    }
    change((s) => ({ ...incoming, active: null, reflections: s.reflections, shared: s.shared }));
    setPin('Auto');
    setDay(dateKey());
    navigate('Today');
    close();
    notify('Workspace restored · reflections kept');
  }
  return (
    <Col gap={12}>
      <Heading title="Move your workspace" />
      <Txt size={13} color={c.sub}>
        Web only · move your goals, plans, routines, habit logs and results between sites using a
        private JSON file. Reflections and running timers stay here. Neither private nor synced notes
        are in the export.
      </Txt>
      <Txt size={13} color={c.sub}>
        The download is not encrypted. Keep it out of your hosting folder and source repository.
      </Txt>
      <Btn title="Export workspace" onPress={save} tone="soft" />
      <Btn title="Import workspace" onPress={choose} tone="line" disabled={!!db.active} />
      {db.active && <Txt color={c.sub}>Finish your timer before restoring data.</Txt>}
      {!!message && <Txt color={c.red}>{message}</Txt>}
      {incoming && (
        <Col gap={12} style={{ backgroundColor: c.wash, padding: 14, borderRadius: 12 }}>
          <Txt w={3}>Review before restoring</Txt>
          <Txt>
            {incoming.goals.length} goals · {incoming.tasks.length} activities ·{' '}
            {incoming.habits.length} habits · {incoming.sessions.length} sessions ·{' '}
            {incoming.plans.length} roadmap plans
          </Txt>
          <Txt size={13}>
            This replaces the structured workspace and settings on this site. Export the current
            workspace first if you want to keep it. Existing device-only reflections are preserved.
          </Txt>
          <Btn
            title={confirmed ? 'Confirm replacement' : 'Restore this workspace'}
            onPress={accept}
            tone={confirmed ? 'danger' : 'primary'}
          />
          <Btn title="Cancel import" onPress={() => preview(null)} tone="text" />
        </Col>
      )}
      <Line />
    </Col>
  );
}
