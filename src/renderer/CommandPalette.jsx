import { useRef, useState } from 'react';
import {
  Dialog, DialogSurface, DialogBody, SearchBox, Button, Caption1, Text, makeStyles, tokens, useArrowNavigationGroup,
} from '@fluentui/react-components';
import {
  Add20Regular, CalendarToday20Regular, CalendarLtr20Regular, TrayItemAdd20Regular, CheckmarkCircle20Regular,
  Settings20Regular, Circle20Regular, Star20Filled,
} from '@fluentui/react-icons';
import { describeDue, isOpen } from '../core/tasks.js';
import { call } from './useNudge.js';

const PAGES = [
  { page: 'today', label: 'Go to Today', icon: <CalendarToday20Regular /> },
  { page: 'upcoming', label: 'Go to Upcoming', icon: <CalendarLtr20Regular /> },
  { page: 'inbox', label: 'Go to Inbox', icon: <TrayItemAdd20Regular /> },
  { page: 'done', label: 'Go to Done', icon: <CheckmarkCircle20Regular /> },
  { page: 'settings', label: 'Open Settings', icon: <Settings20Regular /> },
];

const useStyles = makeStyles({
  surface: { width: 'min(620px, 92vw)', padding: tokens.spacingVerticalM, alignSelf: 'start', marginTop: '12vh' },
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  search: { width: '100%', maxWidth: 'none' },
  list: { display: 'flex', flexDirection: 'column', gap: '2px', maxHeight: '50vh', overflowY: 'auto' },
  item: { justifyContent: 'flex-start', width: '100%', minHeight: '40px', fontWeight: tokens.fontWeightRegular, textAlign: 'start' },
  label: { flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  hint: { color: tokens.colorNeutralForeground3, flexShrink: 0, marginLeft: tokens.spacingHorizontalM },
  star: { color: tokens.colorPaletteMarigoldForeground1 },
  empty: { color: tokens.colorNeutralForeground3, padding: tokens.spacingVerticalS },
  foot: { color: tokens.colorNeutralForeground3, paddingInline: tokens.spacingHorizontalS },
});

/** Ctrl+K: find any task, jump anywhere, or add what you typed. */
export default function CommandPalette({ open, onClose, tasks, now, onEdit, onPage }) {
  const s = useStyles();
  const [q, setQ] = useState('');
  const listRef = useRef(null);
  const nav = useArrowNavigationGroup({ axis: 'vertical', circular: true });
  const needle = q.trim().toLowerCase();

  const found = tasks
    .filter((t) => !needle || `${t.title} ${t.note ?? ''} ${t.mail?.from ?? ''}`.toLowerCase().includes(needle))
    .sort((a, b) => (isOpen(b) - isOpen(a)) || (!!b.important - !!a.important))
    .slice(0, needle ? 8 : 5);
  const pages = PAGES.filter((p) => !needle || p.label.toLowerCase().includes(needle));

  const close = () => { setQ(''); onClose(); };
  const run = (fn) => async () => { if (await fn() !== null) close(); };
  const items = [
    ...found.map((t) => ({
      key: t.id, icon: t.important ? <Star20Filled className={s.star} /> : <Circle20Regular />, label: t.title,
      hint: t.done ? 'Done' : describeDue(t, now) || 'No date', act: () => (t.done ? onPage('done') : onEdit(t)),
    })),
    ...pages.map((p) => ({ key: p.page, icon: p.icon, label: p.label, hint: '', act: () => onPage(p.page) })),
  ];
  // Matches come first so Enter opens what he searched for; adding is the fallback.
  if (needle) items.splice(found.length, 0, { key: 'add', icon: <Add20Regular />, label: `Add task: ${q.trim()}`, hint: found.length ? '' : 'Enter', act: () => call('task:add', q.trim()) });

  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) close(); }}>
      <DialogSurface className={s.surface} aria-label="Search and commands">
        <DialogBody className={s.body}>
          <SearchBox
            className={s.search} size="large" autoFocus value={q} placeholder="Search tasks, or type a new one"
            onChange={(_, d) => setQ(d.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && items[0]) { e.preventDefault(); run(items[0].act)(); }
              if (e.key === 'ArrowDown') { e.preventDefault(); listRef.current?.querySelector('button')?.focus(); }
            }}
          />
          <div className={s.list} ref={listRef} {...nav} role="list">
            {items.map((it) => (
              <Button key={it.key} role="listitem" className={s.item} appearance="subtle" icon={it.icon} onClick={run(it.act)}>
                <Text className={s.label}>{it.label}</Text>
                {it.hint && <Caption1 className={s.hint}>{it.hint}</Caption1>}
              </Button>
            ))}
            {!items.length && <Text className={s.empty}>Nothing matches.</Text>}
          </div>
          <Caption1 className={s.foot}>↑ ↓ to move · Enter to choose · Esc to close</Caption1>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
