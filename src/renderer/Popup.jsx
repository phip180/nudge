import { useEffect } from 'react';
import {
  Title2, Text, Caption1, Button, Link, Subtitle2, Tooltip, makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components';
import { Dismiss20Regular, Snooze20Regular } from '@fluentui/react-icons';
import { popupSelection } from '../core/tasks.js';
import { useNudge, call } from './useNudge.js';
import TaskRow from './TaskRow.jsx';

const useStyles = makeStyles({
  shell: {
    height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
    border: '1px solid var(--nudge-layer-stroke)',
  },
  head: {
    display: 'grid', gridTemplateColumns: 'auto 1fr auto', alignItems: 'center', columnGap: tokens.spacingHorizontalL,
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalL} ${tokens.spacingVerticalL} ${tokens.spacingHorizontalXL}`,
    WebkitAppRegion: 'drag',
  },
  noDrag: { WebkitAppRegion: 'no-drag', alignSelf: 'start' },
  // The count is the headline: how much is waiting on him, at a glance.
  count: {
    display: 'grid', placeItems: 'center', width: '52px', height: '52px', borderRadius: tokens.borderRadiusCircular,
    backgroundColor: tokens.colorBrandBackground, color: tokens.colorNeutralForegroundOnBrand,
    fontFamily: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif",
    fontSize: tokens.fontSizeHero700, fontWeight: tokens.fontWeightSemibold, lineHeight: 1,
    fontVariantNumeric: 'tabular-nums',
  },
  countLate: { backgroundColor: tokens.colorPaletteRedBackground3 },
  heading: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  title: { fontFamily: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif" },
  sub: { color: tokens.colorNeutralForeground2 },
  late: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  list: {
    flexGrow: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS,
    padding: `0 ${tokens.spacingHorizontalL} ${tokens.spacingVerticalM}`,
  },
  layer: {
    display: 'flex', flexDirection: 'column', gap: '2px', padding: tokens.spacingVerticalXS,
    backgroundColor: 'var(--nudge-layer)', border: '1px solid var(--nudge-layer-stroke)', borderRadius: tokens.borderRadiusXLarge,
  },
  group: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalXS} 0` },
  lateHead: { color: tokens.colorPaletteRedForeground1 },
  muted: { color: tokens.colorNeutralForeground3 },
  foot: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, flexWrap: 'wrap',
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}`,
    backgroundColor: 'var(--nudge-layer)', borderTop: '1px solid var(--nudge-layer-stroke)',
  },
  links: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  buttons: { display: 'flex', gap: tokens.spacingHorizontalS, marginLeft: 'auto' },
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
        <div className={mergeClasses(s.count, sel.overdue.length > 0 && s.countLate)} aria-hidden>{shown.length}</div>
        <div className={s.heading}>
          <Title2 id="nudge-title" as="h1" className={s.title}>
            {shown.length === 1 ? 'One thing needs you today' : `${shown.length} things need you today`}
          </Title2>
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
          <>
            <div className={s.group}><Subtitle2 className={s.lateHead}>Overdue</Subtitle2><Caption1 className={s.muted}>{sel.overdue.length}</Caption1></div>
            <div className={s.layer}>{sel.overdue.map((t) => <TaskRow key={t.id} task={t} now={now} compact />)}</div>
          </>
        )}
        {sel.today.length > 0 && (
          <>
            <div className={s.group}><Subtitle2>Due today</Subtitle2><Caption1 className={s.muted}>{sel.today.length}</Caption1></div>
            <div className={s.layer}>{sel.today.map((t) => <TaskRow key={t.id} task={t} now={now} compact />)}</div>
          </>
        )}
      </div>
      <footer className={s.foot}>
        {(sel.restCount > 0 || sel.undatedCount > 0) && (
          <div className={s.links}>
            {sel.restCount > 0 && <Link onClick={() => call('popup:openMain')}>+ {sel.restCount} other open task{sel.restCount > 1 ? 's' : ''}</Link>}
            {sel.undatedCount > 0 && <Link onClick={() => call('popup:openMain')}>{sel.undatedCount} without a date</Link>}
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
