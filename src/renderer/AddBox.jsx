import { useState, useRef } from 'react';
import { Input, Button, Badge, Tooltip, makeStyles, tokens } from '@fluentui/react-components';
import { Add20Regular, MailArrowDown20Regular, CalendarLtr16Regular, ArrowRepeatAll16Regular } from '@fluentui/react-icons';
import { parseQuickAdd } from '../core/quickadd.js';
import { describeDue, makeTask } from '../core/tasks.js';
import { call } from './useNudge.js';

const useStyles = makeStyles({
  wrap: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  line: { display: 'flex', gap: tokens.spacingHorizontalS },
  input: { flexGrow: 1 },
  preview: { display: 'flex', gap: tokens.spacingHorizontalXS, minHeight: '22px', paddingLeft: tokens.spacingHorizontalXS },
});

/** One line of plain words becomes a task; the badges show what was understood before Enter. */
export function ParsePreview({ text, now }) {
  const s = useStyles();
  if (!text.trim()) return <div className={s.preview} />;
  const p = parseQuickAdd(text, now);
  return (
    <div className={s.preview} aria-live="polite">
      {p.due
        ? <Badge appearance="tint" color="brand" icon={<CalendarLtr16Regular />}>{describeDue(makeTask(p), now)}</Badge>
        : <Badge appearance="tint" color="informative">No date: goes to Inbox</Badge>}
      {p.repeat && <Badge appearance="tint" color="brand" icon={<ArrowRepeatAll16Regular />}>{p.repeat}</Badge>}
    </div>
  );
}

export default function AddBox({ now, size = 'large', onOutlookResult, showOutlook = true, autoFocus }) {
  const s = useStyles();
  const [text, setText] = useState('');
  const saving = useRef(false);
  const add = async () => {
    if (saving.current || !text.trim()) return;
    saving.current = true;
    try { if (!await call('task:add', text)) return; }
    finally { saving.current = false; }
    setText(current => current === text ? '' : current);
  };
  return (
    <div className={s.wrap}>
      <div className={s.line}>
        <Input
          className={s.input}
          size={size}
          autoFocus={autoFocus}
          value={text}
          onChange={(_, d) => setText(d.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing) add(); }}
          contentBefore={<Add20Regular />}
          placeholder="New task, e.g. Call Musoke Friday 3pm"
          aria-label="New task"
        />
        <Button size={size} appearance="primary" onClick={add} disabled={!text.trim()}>Add</Button>
        {showOutlook && (
          <Tooltip content="Make a task from the email selected in Outlook" relationship="description">
            <Button data-tour="outlook" size={size} icon={<MailArrowDown20Regular />}
              onClick={async () => onOutlookResult?.(await call('outlook:addSelected'))}>
              From Outlook
            </Button>
          </Tooltip>
        )}
      </div>
      <ParsePreview text={text} now={now} />
    </div>
  );
}
