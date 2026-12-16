import { useState } from 'react';
import { Button, Caption1, ProgressBar, Subtitle2, Title3, Tooltip, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { Checkmark20Regular, Edit20Regular, Clock16Regular } from '@fluentui/react-icons';
import { describeDue, isOverdue } from '../core/tasks.js';
import { call } from './useNudge.js';
import { SnoozeMenu, StarButton } from './TaskRow.jsx';

const useStyles = makeStyles({
  wrap: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  card: {
    display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', columnGap: tokens.spacingHorizontalXL, rowGap: tokens.spacingVerticalM,
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalXL}`,
    backgroundColor: 'var(--nudge-layer-strong)', border: '1px solid var(--nudge-layer-stroke)',
    borderRadius: tokens.borderRadiusXLarge, boxShadow: 'var(--nudge-shadow)',
    transitionProperty: 'opacity, transform', transitionDuration: '260ms', transitionTimingFunction: tokens.curveAccelerateMid,
    '@media (max-width: 760px)': { gridTemplateColumns: '1fr' },
  },
  leaving: { opacity: 0, transform: 'scale(0.98)' },
  text: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS, minWidth: 0 },
  title: { fontFamily: "'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif", overflowWrap: 'anywhere' },
  meta: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS, color: tokens.colorNeutralForeground2 },
  late: { color: tokens.colorPaletteRedForeground1, fontWeight: tokens.fontWeightSemibold },
  star: { color: tokens.colorPaletteMarigoldForeground1 },
  steps: { maxWidth: '280px' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center' },
});

/** The single most pressing task, large, so the next move is obvious. */
export default function UpNext({ task, now, onEdit }) {
  const s = useStyles();
  const [leaving, setLeaving] = useState(null);
  const late = isOverdue(task, now);
  const doneSteps = task.steps?.filter((x) => x.done).length ?? 0;
  const finish = () => {
    if (leaving) return;
    setLeaving(task.id);
    const quick = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => call('task:complete', task.id, task.due).finally(() => setLeaving(false)), quick ? 0 : 260);
  };
  return (
    <section className={s.wrap} aria-label="Up next">
      <Subtitle2>Up next</Subtitle2>
      <div data-tour="upnext" className={mergeClasses(s.card, leaving === task.id && s.leaving)}>
        <div className={s.text}>
          <Title3 as="h2" className={s.title}>{task.title}</Title3>
          <Caption1 className={s.meta}>
            <span className={late ? s.late : undefined}>{task.time && <Clock16Regular aria-hidden />} {describeDue(task, now)}</span>
            {task.steps?.length > 0 && <span>{doneSteps} of {task.steps.length} steps</span>}
          </Caption1>
          {task.steps?.length > 0 && (
            <ProgressBar className={s.steps} value={doneSteps / task.steps.length} color="success" aria-label="Checklist progress" />
          )}
        </div>
        <div className={s.actions}>
          <StarButton task={task} />
          <Tooltip content="Open" relationship="label">
            <Button appearance="subtle" icon={<Edit20Regular />} onClick={() => onEdit(task)} />
          </Tooltip>
          <SnoozeMenu ids={[task.id]} now={now} appearance="secondary" label="Snooze" />
          <Button appearance="primary" icon={<Checkmark20Regular />} onClick={finish}>Done</Button>
        </div>
      </div>
    </section>
  );
}
