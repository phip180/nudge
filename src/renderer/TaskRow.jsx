import { useState } from 'react';
import {
  Checkbox, Text, Caption1, Button, Menu, MenuTrigger, MenuPopover, MenuList, MenuItem, Tooltip,
  makeStyles, tokens, mergeClasses,
} from '@fluentui/react-components';
import {
  ArrowRepeatAll16Regular, Checkmark20Regular, Mail16Regular, Snooze20Regular, Edit20Regular, Delete20Regular,
  Note16Regular, Clock16Regular, Star20Filled, Star20Regular, Star16Filled, TaskListSquareLtr16Regular,
} from '@fluentui/react-icons';
import { isDueToday, describeDue, isOverdue } from '../core/tasks.js';
import { call } from './useNudge.js';
import { snoozeChoices } from './snooze.js';

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const LEAVE_MS = 260;

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr auto',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalM,
    minHeight: '52px',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    transitionProperty: 'background-color, opacity, transform',
    transitionDuration: '160ms',
    transitionTimingFunction: tokens.curveDecelerateMid,
    ':hover': { backgroundColor: 'var(--nudge-row-hover)' },
    ':focus-within': { backgroundColor: 'var(--nudge-row-hover)' },
    ':hover .nudge-quiet': { opacity: 1 },
    ':focus-within .nudge-quiet': { opacity: 1 },
  },
  // Done: the row settles out instead of vanishing, so he sees what he just finished.
  leaving: {
    opacity: 0,
    transform: 'translateX(12px)',
    transitionDuration: `${LEAVE_MS}ms`,
    transitionTimingFunction: tokens.curveAccelerateMid,
  },
  lateRow: {
    backgroundColor: 'var(--nudge-late-row)',
    ':hover': { backgroundColor: 'var(--nudge-late-row-hover)' },
    ':focus-within': { backgroundColor: 'var(--nudge-late-row-hover)' },
  },
  body: { display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, cursor: 'pointer', outlineStyle: 'none' },
  title: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: tokens.fontSizeBase400, lineHeight: tokens.lineHeightBase400 },
  lateTitle: { fontWeight: tokens.fontWeightSemibold },
  doneTitle: { textDecorationLine: 'line-through', color: tokens.colorNeutralForeground3 },
  meta: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM, color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  icon: { display: 'inline-flex', alignItems: 'center', gap: '3px' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalXS },
  // Edit and delete show on hover or keyboard focus, so a long list stays calm.
  quiet: { opacity: 0, transitionProperty: 'opacity', transitionDuration: '120ms' },
  star: { color: tokens.colorPaletteMarigoldForeground1 },
  stepsDone: { color: tokens.colorPaletteGreenForeground1 },
});

export function StarButton({ task, className }) {
  const s = useStyles();
  const on = !!task.important;
  return (
    <Tooltip content={on ? 'Remove star' : 'Star: always shown first'} relationship="label">
      <Button
        className={on ? s.star : className} appearance="subtle" aria-pressed={on}
        icon={on ? <Star20Filled /> : <Star20Regular />}
        onClick={() => call('task:mark', task.id, { important: !on })}
      />
    </Tooltip>
  );
}

export function SnoozeMenu({ ids, now, appearance = 'subtle', label }) {
  return (
    <Menu>
      <MenuTrigger disableButtonEnhancement>
        <Tooltip content="Snooze" relationship={label ? 'description' : 'label'}>
          <Button appearance={appearance} icon={<Snooze20Regular />}>{label}</Button>
        </Tooltip>
      </MenuTrigger>
      <MenuPopover>
        <MenuList>
          {snoozeChoices(now).map((c) => (
            <MenuItem key={c.label} secondaryContent={c.hint} onClick={() => call('task:snooze', ids, null, c.until.toISOString())}>
              {c.label}
            </MenuItem>
          ))}
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}

export default function TaskRow({ task, now, onEdit, compact, onDeleted }) {
  const s = useStyles();
  const [leaving, setLeaving] = useState(false);
  const late = isOverdue(task, now);
  const finish = () => {
    if (leaving) return;
    setLeaving(true);
    setTimeout(() => call('task:complete', task.id, task.due).finally(() => setLeaving(false)), reduceMotion() ? 0 : LEAVE_MS);
  };
  const del = async () => { await call('task:delete', task.id); onDeleted?.(task); };
  // Under "Due today" a plain "Today" says nothing new.
  const dueToday = isDueToday(task, now);
  const due = task.done
    ? `Done ${new Date(task.doneAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
    : describeDue(task, now);
  const quiet = mergeClasses(s.quiet, 'nudge-quiet');

  return (
    <div className={mergeClasses(s.row, late && s.lateRow, leaving && s.leaving)}>
      {compact ? <span /> : (
        <Checkbox
          shape="circular"
          size="large"
          checked={task.done || leaving}
          aria-label={task.done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
          onChange={() => (task.done ? call('task:reopen', task.id) : finish())}
        />
      )}
      <div className={s.body} onClick={() => onEdit?.(task)} role={onEdit ? 'button' : undefined}
        tabIndex={onEdit ? 0 : undefined} onKeyDown={(e) => { if (onEdit && e.key === 'Enter') onEdit(task); }}>
        <Text className={mergeClasses(s.title, late && s.lateTitle, task.done && s.doneTitle)}>{task.title}</Text>
        <Caption1 className={s.meta}>
          {(!dueToday || task.time) && (
            <span className={mergeClasses(s.icon, late && s.late)}>
              {task.time && !task.done && <Clock16Regular aria-hidden />}{due}
            </span>
          )}
          {compact && task.important && <span className={mergeClasses(s.icon, s.star)}><Star16Filled aria-label="Starred" /></span>}
          {task.steps?.length > 0 && (() => {
            const n = task.steps.filter((x) => x.done).length;
            return (
              <span className={mergeClasses(s.icon, n === task.steps.length && s.stepsDone)}>
                <TaskListSquareLtr16Regular aria-hidden />{n}/{task.steps.length}<span className="sr-only"> steps done</span>
              </span>
            );
          })()}
          {task.repeat && <span className={s.icon}><ArrowRepeatAll16Regular aria-label="Repeats" />{task.repeat}</span>}
          {task.mail && <span className={s.icon}><Mail16Regular aria-label="From email" />{task.mail.from || 'Email'}</span>}
          {task.note && !compact && <span className={s.icon}><Note16Regular aria-hidden />Note</span>}
        </Caption1>
      </div>
      {!task.done && (
        <div className={s.actions}>
          {task.mail && (
            <Tooltip content="Open the email in Outlook" relationship="label">
              <Button appearance="subtle" icon={<Mail16Regular />} onClick={() => call('outlook:open', task.mail)} />
            </Tooltip>
          )}
          {!compact && <StarButton task={task} className={quiet} />}
          {(late || dueToday) && (
            <SnoozeMenu ids={[task.id]} now={now} label={compact ? 'Snooze' : undefined} appearance={compact ? 'secondary' : 'subtle'} />
          )}
          {compact && (
            <Button appearance="secondary" icon={<Checkmark20Regular />} onClick={finish}>Done</Button>
          )}
          {!compact && onEdit && (
            <Tooltip content="Edit" relationship="label">
              <Button className={quiet} appearance="subtle" icon={<Edit20Regular />} onClick={() => onEdit(task)} />
            </Tooltip>
          )}
          {!compact && (
            <Tooltip content="Delete" relationship="label">
              <Button className={quiet} appearance="subtle" icon={<Delete20Regular />} onClick={del} />
            </Tooltip>
          )}
        </div>
      )}
      {task.done && !compact && (
        <Tooltip content="Delete" relationship="label">
          <Button className={quiet} appearance="subtle" icon={<Delete20Regular />} onClick={del} />
        </Tooltip>
      )}
    </div>
  );
}
