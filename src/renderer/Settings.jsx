import { useEffect, useState } from 'react';
import {
  Field, Input, Switch, Button, Dropdown, Option, MessageBar, MessageBarBody, MessageBarTitle, Spinner, Text,
  Subtitle2, RadioGroup, Radio, makeStyles, tokens,
} from '@fluentui/react-components';
import { call } from './useNudge.js';
import { uraMonthlyReturns, isOpen } from '../core/tasks.js';

const useStyles = makeStyles({
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, maxWidth: '620px' },
  group: {
    display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM,
    padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalXL} ${tokens.spacingVerticalXL}`,
    backgroundColor: 'var(--nudge-layer)', border: '1px solid var(--nudge-layer-stroke)', borderRadius: tokens.borderRadiusXLarge,
  },
  row: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'end' },
  grow: { flexGrow: 1 },
});

const minutes = (n) => (n < 60 ? `${n} minutes` : n === 60 ? '1 hour' : `${n / 60} hours`);
function MinutesDropdown({ value, options, onChange }) {
  return (
    <Dropdown value={minutes(value)} selectedOptions={[String(value)]} onOptionSelect={(_, d) => onChange(Number(d.optionValue))}>
      {options.map((n) => <Option key={n} value={String(n)}>{minutes(n)}</Option>)}
    </Dropdown>
  );
}

const UPDATE_TEXT = {
  checking: 'Checking GitHub for a new version…',
  downloading: (s) => `Downloading version ${s.version}…`,
  current: (s) => `Nudge ${s.version} is the latest version.`,
  ready: (s) => `Version ${s.version} is ready. It installs when Nudge restarts.`,
};

export default function Settings({ data }) {
  const s = useStyles();
  const st = data.settings;
  const windows = data.platform === 'win32' || data.platform === 'demo';
  const set = (fields) => call('settings:set', fields);
  const [mailResult, setMailResult] = useState(null);
  const [sending, setSending] = useState(false);
  const [token, setToken] = useState('');
  const [update, setUpdate] = useState(data.updateStatus);
  const [myAddress, setMyAddress] = useState('');
  const [address, setAddress] = useState(st.emailTo);
  useEffect(() => window.nudge.onUpdateStatus(setUpdate), []);
  useEffect(() => { if (windows) call('outlook:whoami').then((r) => r?.ok && setMyAddress(r.address)); }, [windows]);

  const testMail = async () => {
    setSending(true);
    setMailResult(await call('outlook:test'));
    setSending(false);
  };
  const updateText = UPDATE_TEXT[update?.state];

  return (
    <div className={s.page}>
      {windows && <section className={s.group} aria-labelledby="h-email">
        <Subtitle2 id="h-email">Email reminders</Subtitle2>
        <Text>Sent through Outlook on this computer: a morning summary, and one email when a task becomes overdue.</Text>
        <Switch label="Send reminder emails" checked={st.emailEnabled} onChange={(_, d) => set({ emailEnabled: d.checked })} />
        <Field label="Send to" hint={myAddress ? `Leave empty to use ${myAddress}` : 'Leave empty to use your own Outlook address'}>
          <Input type="email" value={address} disabled={!st.emailEnabled} placeholder={myAddress || 'your Outlook address'}
            onChange={(_, d) => setAddress(d.value)} onBlur={() => set({ emailTo: address.trim() })} />
        </Field>
        <Field label="Morning summary at">
          <Input type="time" value={st.summaryTime} disabled={!st.emailEnabled} onChange={(_, d) => d.value && set({ summaryTime: d.value })} />
        </Field>
        <div>
          <Button onClick={testMail} disabled={sending || !st.emailEnabled} icon={sending ? <Spinner size="tiny" /> : undefined}>
            {sending ? 'Sending…' : 'Send a test email'}
          </Button>
        </div>
        {mailResult && (
          <MessageBar intent={mailResult.ok ? 'success' : 'error'}>
            <MessageBarBody>
              <MessageBarTitle>{mailResult.ok ? 'Sent' : 'Not sent'}</MessageBarTitle>
              {mailResult.ok ? `Check the inbox of ${mailResult.to}.` : mailResult.error}
            </MessageBarBody>
          </MessageBar>
        )}
        {!mailResult && data.lastMail && !data.lastMail.ok && (
          <MessageBar intent="warning">
            <MessageBarBody><MessageBarTitle>Last reminder email failed</MessageBarTitle>{data.lastMail.error}</MessageBarBody>
          </MessageBar>
        )}
      </section>}

      <section className={s.group} aria-labelledby="h-pop">
        <Subtitle2 id="h-pop">Pop-ups</Subtitle2>
        <Field label="While something is overdue, show the pop-up again every">
          <MinutesDropdown value={st.nagMinutes} options={[15, 30, 60, 120, 240]} onChange={(v) => set({ nagMinutes: v })} />
        </Field>
        <Field label="Closing the pop-up without choosing brings it back after">
          <MinutesDropdown value={st.closeSnoozeMinutes} options={[5, 10, 15, 30, 60]} onChange={(v) => set({ closeSnoozeMinutes: v })} />
        </Field>
        <Field label="After unlocking the computer, show the pop-up at most once every">
          <MinutesDropdown value={st.unlockGapMinutes} options={[5, 15, 30, 60]} onChange={(v) => set({ unlockGapMinutes: v })} />
        </Field>
      </section>

      <section className={s.group} aria-labelledby="h-ura">
        <Subtitle2 id="h-ura">Tax deadlines (Uganda)</Subtitle2>
        <Text>
          Adds three starred tasks that repeat every month on the 15th, when URA expects last month’s PAYE,
          withholding tax and VAT returns and payments. Turn off to remove them; finished ones stay in Done.
        </Text>
        {(() => {
          const ura = uraMonthlyReturns();
          const templates = new Set(ura.map((t) => t.template));
          const open = data.tasks.filter((t) => isOpen(t) && templates.has(t.template));
          const have = new Set(open.map((t) => t.template));
          return (
            <Switch label="Monthly URA returns" checked={open.length > 0}
              onChange={async (_, d) => {
                if (d.checked) { for (const t of ura) if (!have.has(t.template)) await call('task:add', t); }
                else for (const t of open) await call('task:delete', t.id);
              }} />
          );
        })()}
      </section>

      <section className={s.group} aria-labelledby="h-gen">
        <Subtitle2 id="h-gen">General</Subtitle2>
        <Field label="Appearance">
          <RadioGroup layout="horizontal" value={st.theme ?? 'system'} onChange={(_, d) => set({ theme: d.value })}>
            <Radio value="system" label="Match Windows" />
            <Radio value="light" label="Light" />
            <Radio value="dark" label="Dark" />
          </RadioGroup>
        </Field>
        <Switch label="Start Nudge when I sign in" checked={st.openAtLogin} onChange={(_, d) => set({ openAtLogin: d.checked })} />
        <Text>Quick add from anywhere: <strong>Ctrl + Alt + N</strong></Text>
        <div className={s.row}><Button onClick={() => set({ tourDone: false })}>Show the quick tour again</Button></div>
      </section>

      {windows && <section className={s.group} aria-labelledby="h-upd">
        <Subtitle2 id="h-upd">Updates</Subtitle2>
        <Text>Nudge version {data.version}.</Text>
        <div className={s.row}>
          <Field className={s.grow} label="GitHub access token"
            hint={data.hasUpdateToken ? 'A token is saved (encrypted on this computer). Paste a new one to replace it.' : 'Needed once, to download updates from the private repository.'}>
            <Input type="password" value={token} onChange={(_, d) => setToken(d.value)} placeholder={data.hasUpdateToken ? '••••••••' : 'github_pat_…'} />
          </Field>
          <Button disabled={!token.trim()} onClick={async () => { await call('update:setToken', token.trim()); setToken(''); }}>Save token</Button>
        </div>
        <div className={s.row}>
          <Button onClick={() => call('update:check')} disabled={update?.state === 'checking' || update?.state === 'downloading'}>Check for updates</Button>
          {update?.state === 'ready' && <Button appearance="primary" onClick={() => call('update:install')}>Restart and update</Button>}
        </div>
        {updateText && (
          <MessageBar intent={update.state === 'ready' ? 'success' : 'info'}>
            <MessageBarBody>{typeof updateText === 'function' ? updateText(update) : updateText}</MessageBarBody>
          </MessageBar>
        )}
        {update?.state === 'error' && (
          <MessageBar intent="error"><MessageBarBody><MessageBarTitle>Could not update</MessageBarTitle>{update.error}</MessageBarBody></MessageBar>
        )}
      </section>}
    </div>
  );
}
