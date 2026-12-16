import {
  Checkbox, Text, Caption1, Button, Menu, MenuTrigger, MenuPopover, MenuList, MenuItem, Tooltip,
  makeStyles, tokens, mergeClasses,
} from '@fluentui/react-components';
import {
  ArrowRepeatAll16Regular, Checkmark20Regular, Mail16Regular, Snooze20Regular, Edit20Regular, Delete20Regular, Note16Regular,
} from '@fluentui/react-icons';
import { describeDue, isOverdue } from '../core/tasks.js';
import { call } from './useNudge.js';
import { snoozeChoices } from './snooze.js';

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr auto',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalS}`,
    borderRadius: tokens.borderRadiusMedium,
    ':hover': { backgroundColor: tokens.colorSubtleBackgroundHover },
    ':focus-within': { backgroundColor: tokens.colorSubtleBackgroundHover },
  },
  body: { display: 'flex', flexDirection: 'column', minWidth: 0, cursor: 'pointer' },
  title: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  lateRow: { backgroundColor: tokens.colorPaletteRedBackground1, ':hover': { backgroundColor: tokens.colorPaletteRedBackground2 } },
  lateTitle: { fontWeight: tokens.fontWeightSemibold },
  doneTitle: { textDecorationLine: 'line-through', color: tokens.colorNeutralForeground3 },
  meta: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, color: tokens.colorNeutralForeground3 },
  late: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  icon: { display: 'inline-flex', alignItems: 'center', gap: '2px' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalXXS },
});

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
  const late = isOverdue(task, now);
  const del = async () => { await call('task:delete', task.id); onDeleted?.(task); };
  // Under "Due today" a plain "Today" says nothing new.
  const dueToday = !task.done && !late && task.due && !task.time && describeDue(task, now) === 'Today';
  const due = task.done ? `Done ${new Date(task.doneAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : describeDue(task, now);
  return (
    <div className={mergeClasses(s.row, late && s.lateRow)}>
      {compact ? <span /> : <Checkbox
        shape="circular"
        size="large"
        checked={task.done}
        aria-label={task.done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
        onChange={() => call(task.done ? 'task:reopen' : 'task:complete', task.id)}
      />}
      <div className={s.body} onClick={() => onEdit?.(task)} role={onEdit ? 'button' : undefined}
        tabIndex={onEdit ? 0 : undefined} onKeyDown={(e) => { if (onEdit && e.key === 'Enter') onEdit(task); }}>
        <Text className={mergeClasses(s.title, late && s.lateTitle, task.done && s.doneTitle)}>{task.title}</Text>
        <Caption1 className={s.meta}>
          {!dueToday && <span className={late ? s.late : undefined}>{due}</span>}
          {task.repeat && <span className={s.icon}><ArrowRepeatAll16Regular aria-label="Repeats" />{task.repeat}</span>}
          {task.mail && <span className={s.icon}><Mail16Regular aria-label="From email" />{task.mail.from || 'Email'}</span>}
          {task.note && !compact && <span className={s.icon}><Note16Regular aria-label="Has a note" /></span>}
        </Caption1>
      </div>
      {!task.done && (
        <div className={s.actions}>
          {task.mail && (
            <Tooltip content="Open the email in Outlook" relationship="label">
              <Button appearance="subtle" icon={<Mail16Regular />} onClick={() => call('outlook:open', task.mail)} />
            </Tooltip>
          )}
          <SnoozeMenu ids={[task.id]} now={now} label={compact ? 'Snooze' : undefined} appearance={compact ? 'secondary' : 'subtle'} />
          {compact && (
            <Button appearance="secondary" icon={<Checkmark20Regular />} onClick={() => call('task:complete', task.id)}>Done</Button>
          )}
          {!compact && onEdit && (
            <Tooltip content="Edit" relationship="label">
              <Button appearance="subtle" icon={<Edit20Regular />} onClick={() => onEdit(task)} />
            </Tooltip>
          )}
          {!compact && (
            <Tooltip content="Delete" relationship="label">
              <Button appearance="subtle" icon={<Delete20Regular />} onClick={del} />
            </Tooltip>
          )}
        </div>
      )}
      {task.done && !compact && (
        <Tooltip content="Delete" relationship="label">
          <Button appearance="subtle" icon={<Delete20Regular />} onClick={del} />
        </Tooltip>
      )}
    </div>
  );
}
