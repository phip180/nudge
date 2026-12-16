import { useState } from 'react';
import {
  NavDrawer, NavDrawerHeader, NavDrawerBody, NavDrawerFooter, NavItem, CounterBadge, Title2, Subtitle2, Text, Caption1,
  MessageBar, MessageBarBody, MessageBarActions, Button, Skeleton, SkeletonItem, makeStyles, tokens,
} from '@fluentui/react-components';
import {
  CalendarToday20Regular, CalendarToday20Filled, CalendarLtr20Regular, CalendarLtr20Filled, TrayItemAdd20Regular, TrayItemAdd20Filled,
  CheckmarkCircle20Regular, CheckmarkCircle20Filled, Settings20Regular, Settings20Filled, Dismiss16Regular, bundleIcon,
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
  shell: { display: 'flex', height: '100%', backgroundColor: tokens.colorNeutralBackground1 },
  nav: { height: '100%' },
  brand: { padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalS} ${tokens.spacingVerticalS}` },
  main: { flexGrow: 1, overflowY: 'auto', padding: `${tokens.spacingVerticalXXL} ${tokens.spacingHorizontalXXXL}` },
  column: { maxWidth: '760px', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  head: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  summary: { color: tokens.colorNeutralForeground3 },
  lateCount: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  section: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  sectionHead: { display: 'flex', alignItems: 'baseline', gap: tokens.spacingHorizontalS, paddingLeft: tokens.spacingHorizontalS, marginTop: tokens.spacingVerticalS },
  lateHead: { color: tokens.colorPaletteRedForeground1 },
  empty: { padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalS}`, color: tokens.colorNeutralForeground3, display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
});

function Section({ title, tasks, now, onEdit, late, onDeleted }) {
  const s = useStyles();
  if (!tasks.length) return null;
  return (
    <section className={s.section} aria-label={title}>
      <div className={s.sectionHead}>
        <Subtitle2 className={late ? s.lateHead : undefined}>{title}</Subtitle2>
        <Caption1>{tasks.length}</Caption1>
      </div>
      {tasks.map((t) => <TaskRow key={t.id} task={t} now={now} onEdit={onEdit} onDeleted={onDeleted} />)}
    </section>
  );
}

function Empty({ title, children }) {
  const s = useStyles();
  return <div className={s.empty}><Text weight="semibold">{title}</Text><Text>{children}</Text></div>;
}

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
  const onDeleted = (t) => setNotice({ intent: 'info', text: `Deleted “${t.title}”.`, undo: t.id });
  const onOutlook = (r) => setNotice(r.ok ? { intent: 'success', text: `Added “${r.task.title}” to Inbox.` } : { intent: 'error', text: r.error });

  const upcomingByDay = Object.entries(v.upcoming.reduce((acc, t) => ((acc[t.due] ??= []).push(t), acc), {}));

  const pages = {
    today: (
      <>
        <header className={s.head}>
          <Title2 as="h1">Today</Title2>
          <Text className={s.summary}>
            {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            {' · '}
            {v.overdue.length > 0 && <span className={s.lateCount}>{v.overdue.length} overdue · </span>}
            {v.today.length} due today · {v.doneToday.length} done
          </Text>
        </header>
        <AddBox now={now} onOutlookResult={onOutlook} />
        <Section onDeleted={onDeleted} title="Overdue" late tasks={v.overdue} now={now} onEdit={setEditing} />
        <Section onDeleted={onDeleted} title="Due today" tasks={v.today} now={now} onEdit={setEditing} />
        {!leftToday && <Empty title="Nothing left for today.">Add something above, or look ahead in Upcoming.</Empty>}
        {v.inbox.length > 0 && leftToday === 0 && (
          <Button appearance="secondary" onClick={() => setPage('inbox')}>Plan {v.inbox.length} undated task{v.inbox.length > 1 ? 's' : ''}</Button>
        )}
        <Section onDeleted={onDeleted} title="Done today" tasks={v.doneToday} now={now} />
      </>
    ),
    upcoming: (
      <>
        <header className={s.head}><Title2 as="h1">Upcoming</Title2><Text className={s.summary}>Everything with a date after today.</Text></header>
        <AddBox now={now} onOutlookResult={onOutlook} />
        {upcomingByDay.map(([day, list]) => <Section onDeleted={onDeleted} key={day} title={dayHeading(day)} tasks={list} now={now} onEdit={setEditing} />)}
        {!upcomingByDay.length && <Empty title="Nothing scheduled after today.">Type a day into a task, like “PAYE return 15 January”.</Empty>}
      </>
    ),
    inbox: (
      <>
        <header className={s.head}><Title2 as="h1">Inbox</Title2><Text className={s.summary}>Tasks without a date. Give each one a day so Nudge can remind you.</Text></header>
        <AddBox now={now} onOutlookResult={onOutlook} />
        <Section onDeleted={onDeleted} title="No date yet" tasks={v.inbox} now={now} onEdit={setEditing} />
        {!v.inbox.length && <Empty title="Inbox is clear.">Every task has a date.</Empty>}
      </>
    ),
    done: (
      <>
        <header className={s.head}><Title2 as="h1">Done</Title2><Text className={s.summary}>Untick a task to bring it back.</Text></header>
        <Section onDeleted={onDeleted} title="Finished" tasks={v.done} now={now} />
        {!v.done.length && <Empty title="Nothing finished yet.">Ticked-off tasks collect here.</Empty>}
      </>
    ),
    settings: (
      <>
        <header className={s.head}><Title2 as="h1">Settings</Title2></header>
        <Settings data={data} />
      </>
    ),
  };

  const count = (n, color) => (n ? <CounterBadge count={n} size="small" color={color} /> : null);

  return (
    <div className={s.shell}>
      <NavDrawer className={s.nav} open type="inline" selectedValue={page} onNavItemSelect={(_, d) => setPage(d.value)}>
        <NavDrawerHeader><Subtitle2 className={s.brand}>Nudge</Subtitle2></NavDrawerHeader>
        <NavDrawerBody>
          <NavItem value="today" icon={<Today />}>Today {v.overdue.length ? count(v.overdue.length, 'danger') : count(v.today.length, 'brand')}</NavItem>
          <NavItem value="upcoming" icon={<Upcoming />}>Upcoming</NavItem>
          <NavItem value="inbox" icon={<Inbox />}>Inbox {count(v.inbox.length, 'informative')}</NavItem>
          <NavItem value="done" icon={<Done />}>Done</NavItem>
        </NavDrawerBody>
        <NavDrawerFooter>
          <NavItem value="settings" icon={<Gear />}>Settings</NavItem>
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
