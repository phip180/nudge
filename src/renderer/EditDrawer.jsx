import { useEffect, useState } from 'react';
import {
  OverlayDrawer, DrawerHeader, DrawerHeaderTitle, DrawerBody, DrawerFooter, Button, Field, Input, Textarea,
  Dropdown, Option, Checkbox, Switch, Tooltip, makeStyles, tokens,
} from '@fluentui/react-components';
import { DatePicker } from '@fluentui/react-datepicker-compat';
import { TimePicker, formatDateToTimeString } from '@fluentui/react-timepicker-compat';
import { Dismiss24Regular, Dismiss16Regular, Add16Regular } from '@fluentui/react-icons';
import { ymd, parseYmd, hm, newId } from '../core/tasks.js';
import { call } from './useNudge.js';

const REPEAT_LABELS = { '': 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };

const useStyles = makeStyles({
  // overflowX: the time picker's hidden clear button sits past the edge and made a stray scrollbar.
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, paddingTop: tokens.spacingVerticalS, overflowX: 'hidden' },
  pair: { display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: tokens.spacingHorizontalM },
  fill: { width: '100%', minWidth: 0 },
  footer: { display: 'flex', gap: tokens.spacingHorizontalS },
  steps: { display: 'flex', flexDirection: 'column', gap: '2px' },
  step: { display: 'grid', gridTemplateColumns: '1fr auto', alignItems: 'center', ':hover .nudge-quiet': { opacity: 1 }, ':focus-within .nudge-quiet': { opacity: 1 } },
  stepDone: { textDecorationLine: 'line-through', color: tokens.colorNeutralForeground3 },
  quiet: { opacity: 0, transitionProperty: 'opacity', transitionDuration: '120ms' },
});

const timeToDate = (t) => { if (!t) return null; const d = new Date(); const [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };

export default function EditDrawer({ task, onClose }) {
  const s = useStyles();
  const [f, setF] = useState(null);
  const [newStep, setNewStep] = useState('');
  useEffect(() => {
    setF(task ? { title: task.title, note: task.note || '', due: task.due, time: task.time, repeat: task.repeat || '', important: !!task.important, steps: task.steps ?? [] } : null);
    setNewStep('');
  }, [task]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!f.title.trim()) return;
    const repeat = f.due ? f.repeat || null : null;
    const saved = await call('task:update', task.id, {
      title: f.title.trim(), note: f.note, due: f.due, time: f.due ? f.time : null, repeat,
      important: f.important, steps: newStep.trim() ? [...f.steps, { id: newId(), text: newStep.trim(), done: false }] : f.steps,
    }, task.due);
    if (saved === null) return;
    if (!saved) {
      window.alert('This task changed in another window. Your edits were not saved. Copy any notes before reopening it.');
      return;
    }
    onClose();
  };
  return (
    <OverlayDrawer position="end" size="medium" open={!!task} onOpenChange={(_, d) => { if (!d.open) onClose(); }}>
      <DrawerHeader>
        <DrawerHeaderTitle action={<Button appearance="subtle" aria-label="Close" icon={<Dismiss24Regular />} onClick={onClose} />}>
          Edit task
        </DrawerHeaderTitle>
      </DrawerHeader>
      {f && (
        <DrawerBody className={s.body}>
          <Field label="Task" required validationMessage={f.title.trim() ? undefined : 'Give the task a name.'}>
            <Input value={f.title} onChange={(_, d) => set('title')(d.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
          </Field>
          <div className={s.pair}>
            <Field label="Due date" hint={f.due ? undefined : 'No date: stays in Inbox'}>
              <DatePicker
                className={s.fill}
                value={f.due ? parseYmd(f.due) : null}
                onSelectDate={(d) => set('due')(d ? ymd(d) : null)}
                formatDate={(d) => d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                placeholder="Pick a date"
                allowTextInput
              />
            </Field>
            <Field label="Time" hint="Optional: reminds at this time">
              <TimePicker
                key={task?.id}
                clearable
                className={s.fill}
                hourCycle="h23"
                freeform
                disabled={!f.due}
                selectedTime={timeToDate(f.time)}
                defaultValue={task?.time ?? ''}
                onTimeChange={(_, d) => set('time')(d.selectedTime ? hm(d.selectedTime) : null)}
                formatDateToTimeString={(d) => formatDateToTimeString(d, { hourCycle: 'h23' })}
                startHour={6}
                endHour={22}
                placeholder="Any time"
              />
            </Field>
          </div>
          <Field label="Repeat">
            <Dropdown
              disabled={!f.due}
              value={REPEAT_LABELS[f.repeat]}
              selectedOptions={[f.repeat]}
              onOptionSelect={(_, d) => set('repeat')(d.optionValue)}
            >
              {Object.entries(REPEAT_LABELS).map(([v, l]) => <Option key={v} value={v}>{l}</Option>)}
            </Dropdown>
          </Field>
          <Switch label="Star this task: it shows first everywhere" checked={f.important} onChange={(_, d) => set('important')(d.checked)} />
          <Field label="Checklist" hint={f.steps.length ? `${f.steps.filter((x) => x.done).length} of ${f.steps.length} done` : 'Break a big task into steps, e.g. month-end close'}>
            <div className={s.steps}>
              {f.steps.map((x) => (
                <div key={x.id} className={s.step}>
                  <Checkbox
                    checked={x.done} label={<span className={x.done ? s.stepDone : undefined}>{x.text}</span>}
                    onChange={(_, d) => set('steps')(f.steps.map((y) => (y.id === x.id ? { ...y, done: !!d.checked } : y)))}
                  />
                  <Tooltip content="Remove step" relationship="label">
                    <Button className={`${s.quiet} nudge-quiet`} size="small" appearance="subtle" icon={<Dismiss16Regular />}
                      onClick={() => set('steps')(f.steps.filter((y) => y.id !== x.id))} />
                  </Tooltip>
                </div>
              ))}
              <Input
                contentBefore={<Add16Regular />} placeholder="Add a step, then Enter" value={newStep} appearance="underline"
                onChange={(_, d) => setNewStep(d.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newStep.trim()) {
                    set('steps')([...f.steps, { id: newId(), text: newStep.trim(), done: false }]); setNewStep('');
                  }
                }}
              />
            </div>
          </Field>
          <Field label="Note">
            <Textarea value={f.note} onChange={(_, d) => set('note')(d.value)} resize="vertical" rows={5} />
          </Field>
        </DrawerBody>
      )}
      <DrawerFooter className={s.footer}>
        <Button appearance="primary" onClick={save} disabled={!f?.title.trim()}>Save</Button>
        <Button onClick={onClose}>Cancel</Button>
      </DrawerFooter>
    </OverlayDrawer>
  );
}
