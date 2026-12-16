import { useState } from 'react';
import {
  NavDrawer, NavDrawerHeader, NavDrawerBody, NavDrawerFooter, NavItem, CounterBadge, Title1, Subtitle2, Text, Caption1,
  MessageBar, MessageBarBody, MessageBarActions, Button, Skeleton, SkeletonItem, ProgressBar, Field, Image,
  makeStyles, mergeClasses, tokens,
} from '@fluentui/react-components';
import {
  CalendarToday20Regular, CalendarToday20Filled, CalendarLtr20Regular, CalendarLtr20Filled, TrayItemAdd20Regular, TrayItemAdd20Filled,
  CheckmarkCircle20Regular, CheckmarkCircle20Filled, Settings20Regular, Settings20Filled, Dismiss16Regular, bundleIcon,
  CheckmarkStarburst24Regular,
} from '@fluentui/react-icons';
import { views, parseYmd } from '../core/tasks.js';
import { useNudge, call } from './useNudge.js';
import TaskRow from './TaskRow.jsx';
import AddBox from './AddBox.jsx';
import EditDrawer from './EditDrawer.jsx';
import Settings from './Settings.jsx';

const Today = bundleIcon(CalendarToday20Filled, CalendarToday20Regular);
const Upcoming = bundleIcon(CalendarLtr20Filled, CalendarLtr20Regular);
const Inbox = bundleIcon(TrayItemAdd20Filled, TrayItemAdd20Regular);
const Done = bundleIcon(CheckmarkCircle20Filled, CheckmarkCircle20Regular);
const Gear = bundleIcon(Settings20Filled, Settings20Regular);

const useStyles = makeStyles({
  shell: { display: 'flex', height: '100%' },
  nav: { height: '100%', backgroundColor: 'transparent', borderRightStyle: 'none' },
  navItem: {
    backgroundColor: 'transparent',
    ':hover': { backgroundColor: 'var(--nudge-row-hover)' },
  },
  navSelected: { backgroundColor: 'var(--nudge-layer)', ':hover': { backgroundColor: 'var(--nudge-layer)' } },
  brand: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, padding: `${tokens.spacingVerticalL} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalM}` },
  main: { flexGrow: 1, overflowY: 'auto', padding: `${tokens.spacingVerticalXXXL} ${tokens.spacingHorizontalXXXL} ${tokens.spacingVerticalXXXL} ${tokens.spacingHorizontalXL}` },
  column: { maxWidth: '780px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXL },
  head: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  title: { fontFamily: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif", letterSpacing: '-0.01em' },
  summary: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
  lateCount: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  progress: { maxWidth: '360px' },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  sectionHead: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, paddingLeft: tokens.spacingHorizontalXS },
  lateHead: { color: tokens.colorPaletteRedForeground1 },
  // A Windows 11 "layer": translucent surface on the Mica base with a hairline edge.
  layer: {
    display: 'flex', flexDirection: 'column', gap: '2px', padding: tokens.spacingVerticalXS,
    backgroundColor: 'var(--nudge-layer)', border: '1px solid var(--nudge-layer-stroke)',
    borderRadius: tokens.borderRadiusXLarge,
  },
  composer: {
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalM} ${tokens.spacingVerticalXS}`,
    backgroundColor: 'var(--nudge-layer)', border: '1px solid var(--nudge-layer-stroke)',
    borderRadius: tokens.borderRadiusXLarge,
  },
  empty: {
    display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: tokens.spacingHorizontalL, alignItems: 'center',
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXL}`,
    backgroundColor: 'var(--nudge-layer)', border: '1px solid var(--nudge-layer-stroke)', borderRadius: tokens.borderRadiusXLarge,
  },
  emptyIcon: { color: tokens.colorPaletteGreenForeground1, fontSize: '32px' },
  emptyText: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  muted: { color: tokens.colorNeutralForeground3 },
});

function Section({ title, tasks, now, onEdit, late, onDeleted }) {
  const s = useStyles();
  if (!tasks.length) return null;
  return (
    <section className={s.section} aria-label={title}>
      <div className={s.sectionHead}>
        <Subtitle2 className={late ? s.lateHead : undefined}>{title}</Subtitle2>
        <Caption1 className={s.muted}>{tasks.length}</Caption1>
      </div>
      <div className={s.layer}>
        {tasks.map((t) => <TaskRow key={t.id} task={t} now={now} onEdit={onEdit} onDeleted={onDeleted} />)}
      </div>
    </section>
  );
}

function Empty({ title, children }) {
  const s = useStyles();
  return (
    <div className={s.empty}>
      <CheckmarkStarburst24Regular className={s.emptyIcon} />
      <div className={s.emptyText}><Text weight="semibold" size={400}>{title}</Text><Text className={s.muted}>{children}</Text></div>
    </div>
  );
}

const greeting = (now) => (now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening');
const dayHeading = (ymdStr) => parseYmd(ymdStr).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export default function App() {
  const s = useStyles();
  const { data, now } = useNudge();
  const [page, setPage] = useState('today');
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState(null);

  if (!data) {
    return (
      <div className={s.shell}><div className={s.main}><Skeleton aria-label="Loading tasks"><SkeletonItem size={32} /><br /><SkeletonItem /><br /><SkeletonItem /></Skeleton></div></div>
    );
  }

  const v = views(data.tasks, now);
  const leftToday = v.overdue.length + v.today.length;
  const totalToday = leftToday + v.doneToday.length;
  const onDeleted = (t) => setNotice({ intent: 'info', text: `Deleted “${t.title}”.`, undo: t.id });
  const onOutlook = (r) => setNotice(r.ok ? { intent: 'success', text: `Added “${r.task.title}” to Inbox.` } : { intent: 'error', text: r.error });

  const upcomingByDay = Object.entries(v.upcoming.reduce((acc, t) => ((acc[t.due] ??= []).push(t), acc), {}));

  const pages = {
    today: (
      <>
        <header className={s.head}>
          <Title1 as="h1" className={s.title}>{greeting(now)}</Title1>
          <Text className={s.summary}>
            {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}.{' '}
            {leftToday === 0 ? 'Nothing left for today.' : (
              <>
                {v.overdue.length > 0 && <span className={s.lateCount}>{v.overdue.length} overdue</span>}
                {v.overdue.length > 0 && v.today.length > 0 && ' and '}
                {v.today.length > 0 && `${v.today.length} due today`}.
              </>
            )}
          </Text>
          {totalToday > 0 && (
            <Field className={s.progress} validationState="none" validationMessage={`${v.doneToday.length} of ${totalToday} done today`}>
              <ProgressBar value={v.doneToday.length / totalToday} thickness="large" color={leftToday ? 'brand' : 'success'} />
            </Field>
          )}
        </header>
        <div className={s.composer}><AddBox now={now} onOutlookResult={onOutlook} /></div>
        <Section onDeleted={onDeleted} title="Overdue" late tasks={v.overdue} now={now} onEdit={setEditing} />
        <Section onDeleted={onDeleted} title="Due today" tasks={v.today} now={now} onEdit={setEditing} />
        {!leftToday && <Empty title="All clear for today.">Add something above, or look ahead in Upcoming.</Empty>}
        {v.inbox.length > 0 && leftToday === 0 && (
          <Button appearance="secondary" onClick={() => setPage('inbox')}>Plan {v.inbox.length} undated task{v.inbox.length > 1 ? 's' : ''}</Button>
        )}
        <Section onDeleted={onDeleted} title="Done today" tasks={v.doneToday} now={now} />
      </>
    ),
    upcoming: (
      <>
        <header className={s.head}><Title1 as="h1" className={s.title}>Upcoming</Title1><Text className={s.summary}>Everything with a date after today.</Text></header>
        <div className={s.composer}><AddBox now={now} onOutlookResult={onOutlook} /></div>
        {upcomingByDay.map(([day, list]) => <Section onDeleted={onDeleted} key={day} title={dayHeading(day)} tasks={list} now={now} onEdit={setEditing} />)}
        {!upcomingByDay.length && <Empty title="Nothing scheduled after today.">Type a day into a task, like “PAYE return 15 January”.</Empty>}
      </>
    ),
    inbox: (
      <>
        <header className={s.head}><Title1 as="h1" className={s.title}>Inbox</Title1><Text className={s.summary}>Tasks without a date. Give each one a day so Nudge can remind you.</Text></header>
        <div className={s.composer}><AddBox now={now} onOutlookResult={onOutlook} /></div>
        <Section onDeleted={onDeleted} title="No date yet" tasks={v.inbox} now={now} onEdit={setEditing} />
        {!v.inbox.length && <Empty title="Inbox is clear.">Every task has a date.</Empty>}
      </>
    ),
    done: (
      <>
        <header className={s.head}><Title1 as="h1" className={s.title}>Done</Title1><Text className={s.summary}>Untick a task to bring it back.</Text></header>
        <Section onDeleted={onDeleted} title="Finished" tasks={v.done} now={now} />
        {!v.done.length && <Empty title="Nothing finished yet.">Ticked-off tasks collect here.</Empty>}
      </>
    ),
    settings: (
      <>
        <header className={s.head}><Title1 as="h1" className={s.title}>Settings</Title1></header>
        <Settings data={data} />
      </>
    ),
  };

  const count = (n, color) => (n ? <CounterBadge count={n} size="small" color={color} /> : null);

  return (
    <div className={s.shell}>
      <NavDrawer className={s.nav} open type="inline" selectedValue={page} onNavItemSelect={(_, d) => setPage(d.value)}>
        <NavDrawerHeader>
          <div className={s.brand}><Image src="./icon.png" width={24} height={24} alt="" /><Subtitle2>Nudge</Subtitle2></div>
        </NavDrawerHeader>
        <NavDrawerBody>
          <NavItem className={mergeClasses(s.navItem, page === 'today' && s.navSelected)} value="today" icon={<Today />}>Today {v.overdue.length ? count(v.overdue.length, 'danger') : count(v.today.length, 'brand')}</NavItem>
          <NavItem className={mergeClasses(s.navItem, page === 'upcoming' && s.navSelected)} value="upcoming" icon={<Upcoming />}>Upcoming</NavItem>
          <NavItem className={mergeClasses(s.navItem, page === 'inbox' && s.navSelected)} value="inbox" icon={<Inbox />}>Inbox {count(v.inbox.length, 'informative')}</NavItem>
          <NavItem className={mergeClasses(s.navItem, page === 'done' && s.navSelected)} value="done" icon={<Done />}>Done</NavItem>
        </NavDrawerBody>
        <NavDrawerFooter>
          <NavItem className={mergeClasses(s.navItem, page === 'settings' && s.navSelected)} value="settings" icon={<Gear />}>Settings</NavItem>
        </NavDrawerFooter>
      </NavDrawer>
      <main className={s.main}>
        <div className={s.column}>
          {notice && (
            <MessageBar intent={notice.intent}>
              <MessageBarBody>{notice.text}</MessageBarBody>
              <MessageBarActions
                containerAction={<Button appearance="transparent" aria-label="Dismiss" icon={<Dismiss16Regular />} onClick={() => setNotice(null)} />}
              >
                {notice.undo && <Button onClick={async () => { await call('task:restore', notice.undo); setNotice(null); }}>Undo</Button>}
              </MessageBarActions>
            </MessageBar>
          )}
          {pages[page]}
        </div>
      </main>
      <EditDrawer task={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
