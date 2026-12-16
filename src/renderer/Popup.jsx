import { useEffect } from 'react';
import {
  Title3, Text, Caption1, Button, Link, Subtitle2, Tooltip, makeStyles, tokens,
} from '@fluentui/react-components';
import { Dismiss20Regular, AlertUrgent24Regular, Snooze20Regular } from '@fluentui/react-icons';
import { popupSelection } from '../core/tasks.js';
import { useNudge, call } from './useNudge.js';
import TaskRow from './TaskRow.jsx';

const useStyles = makeStyles({
  shell: {
    height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
    backgroundColor: tokens.colorNeutralBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  head: {
    display: 'grid', gridTemplateColumns: 'auto 1fr auto', alignItems: 'start', columnGap: tokens.spacingHorizontalM,
    padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalL} ${tokens.spacingVerticalM}`,
    WebkitAppRegion: 'drag',
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  noDrag: { WebkitAppRegion: 'no-drag' },
  bell: { color: tokens.colorNeutralForeground2, alignSelf: 'center' },
  heading: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  sub: { color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  list: { flexGrow: 1, overflowY: 'auto', padding: `0 ${tokens.spacingHorizontalS} ${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}` },
  group: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalS} 0` },
  lateHead: { color: tokens.colorPaletteRedForeground1 },
  foot: {
    display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL} ${tokens.spacingVerticalL}`,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  links: { display: 'flex', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  buttons: { display: 'flex', justifyContent: 'flex-end', gap: tokens.spacingHorizontalS },
});

export default function Popup() {
  const s = useStyles();
  const { data, now } = useNudge();
  // Esc behaves like the close button: a short snooze, never a silent dismiss.
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') call('popup:dismiss'); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  if (!data) return null;

  const sel = popupSelection(data.tasks, now);
  const shown = [...sel.overdue, ...sel.today];
  const minutes = data.settings.closeSnoozeMinutes;
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className={s.shell} role="alertdialog" aria-labelledby="nudge-title" aria-describedby="nudge-sub">
      <header className={s.head}>
        <AlertUrgent24Regular className={s.bell} />
        <div className={s.heading}>
          <Title3 id="nudge-title" as="h1">These need you today</Title3>
          <Text id="nudge-sub" className={s.sub}>
            {greeting}.{' '}
            {sel.overdue.length > 0 && <span className={s.late}>{sel.overdue.length} overdue</span>}
            {sel.overdue.length > 0 && sel.today.length > 0 && ' · '}
            {sel.today.length > 0 && `${sel.today.length} due today`}
          </Text>
        </div>
        <Tooltip content={`Close. Shows again in ${minutes} minutes.`} relationship="label">
          <Button className={s.noDrag} appearance="subtle" icon={<Dismiss20Regular />} onClick={() => call('popup:dismiss')} />
        </Tooltip>
      </header>
      <div className={s.list}>
        {sel.overdue.length > 0 && (
          <div className={s.group}><Subtitle2 className={s.lateHead}>Overdue</Subtitle2><Caption1>{sel.overdue.length}</Caption1></div>
        )}
        {sel.overdue.map((t) => <TaskRow key={t.id} task={t} now={now} compact />)}
        {sel.today.length > 0 && (
          <div className={s.group}><Subtitle2>Due today</Subtitle2><Caption1>{sel.today.length}</Caption1></div>
        )}
        {sel.today.map((t) => <TaskRow key={t.id} task={t} now={now} compact />)}
      </div>
      <footer className={s.foot}>
        {(sel.restCount > 0 || sel.undatedCount > 0) && (
          <div className={s.links}>
            {sel.restCount > 0 && <Link onClick={() => call('popup:openMain')}>+ {sel.restCount} other open task{sel.restCount > 1 ? 's' : ''}</Link>}
            {sel.undatedCount > 0 && <Link onClick={() => call('popup:openMain')}>{sel.undatedCount} task{sel.undatedCount > 1 ? 's have' : ' has'} no date: plan {sel.undatedCount > 1 ? 'them' : 'it'}</Link>}
          </div>
        )}
        <div className={s.buttons}>
          <Button icon={<Snooze20Regular />} disabled={!shown.length}
            onClick={async () => { await call('task:snooze', shown.map((t) => t.id), 60); call('popup:close'); }}>
            Snooze all 1 hour
          </Button>
          <Button appearance="primary" autoFocus onClick={() => call('popup:openMain')}>Open Nudge</Button>
        </div>
      </footer>
    </div>
  );
}
