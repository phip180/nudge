import { useEffect, useState } from 'react';
import {
  OverlayDrawer, DrawerHeader, DrawerHeaderTitle, DrawerBody, DrawerFooter, Button, Field, Input, Textarea,
  Dropdown, Option, makeStyles, tokens,
} from '@fluentui/react-components';
import { DatePicker } from '@fluentui/react-datepicker-compat';
import { TimePicker, formatDateToTimeString } from '@fluentui/react-timepicker-compat';
import { Dismiss24Regular } from '@fluentui/react-icons';
import { ymd, parseYmd, hm } from '../core/tasks.js';
import { call } from './useNudge.js';

const REPEAT_LABELS = { '': 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };

const useStyles = makeStyles({
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL, paddingTop: tokens.spacingVerticalS },
  pair: { display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)', gap: tokens.spacingHorizontalM },
  fill: { width: '100%', minWidth: 0 },
  footer: { display: 'flex', gap: tokens.spacingHorizontalS },
});

const timeToDate = (t) => { if (!t) return null; const d = new Date(); const [h, m] = t.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };

export default function EditDrawer({ task, onClose }) {
  const s = useStyles();
  const [f, setF] = useState(null);
  useEffect(() => { setF(task ? { title: task.title, note: task.note || '', due: task.due, time: task.time, repeat: task.repeat || '' } : null); }, [task]);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    if (!f.title.trim()) return;
    const repeat = f.due ? f.repeat || null : null;
    await call('task:update', task.id, {
      title: f.title.trim(), note: f.note, due: f.due, time: f.due ? f.time : null, repeat,
      anchorDay: repeat ? parseYmd(f.due).getDate() : null,
    });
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
