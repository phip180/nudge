import { useEffect, useState } from 'react';
import {
  TeachingPopover, TeachingPopoverSurface, TeachingPopoverHeader, TeachingPopoverBody, TeachingPopoverTitle,
  TeachingPopoverFooter, Text, makeStyles,
} from '@fluentui/react-components';

const useStyles = makeStyles({ surface: { width: '340px', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box' } });
import { call } from './useNudge.js';

// Each step points at a real control, marked in the markup with data-tour="…".
const STEPS = [
  { at: 'add', title: 'Add a task in plain words', text: 'Type it the way you would say it: “Call Musoke Friday 3pm” or “VAT return on the 15th every month”. Nudge picks out the day, time and repeat. Press Enter to save.' },
  { at: 'outlook', title: 'Turn an email into a task', text: 'Select an email in Outlook, then press From Outlook. The task keeps a link back to that email.' },
  { at: 'upnext', title: 'Your next move', text: 'The most pressing task sits here. Tick Done, Snooze it for later, or star it so it always comes first.' },
  { at: 'search', title: 'Find anything', text: 'Press Ctrl+K anywhere in Nudge to search your tasks or jump to a page. Ctrl+N starts a new task.' },
  { at: 'inbox', title: 'Tasks without a date', text: 'Anything without a day waits in Inbox. Give it a date so Nudge can remind you.' },
  { at: 'settings', title: 'Make it yours', text: 'Email reminders, pop-up timing and the URA monthly tax deadlines are set here.' },
  { at: 'today', title: 'Nudge keeps watch', text: 'When you unlock the computer, Nudge shows what is due today. Closing it brings it back in {close} minutes until each task is done or snoozed. Ctrl+Alt+N adds a task from any app.' },
];

/** First-run tour. Shown once; Skip or Esc ends it for good; Settings can replay it. */
export default function Tour({ run, closeMinutes = 15 }) {
  const cls = useStyles();
  const [steps, setSteps] = useState(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    if (!run) { setSteps(null); return undefined; }
    // Wait for the nav drawer to finish sliding in, then keep only steps whose control is on screen.
    const id = setTimeout(() => {
      setSteps(STEPS.map((s) => ({ ...s, el: document.querySelector(`[data-tour="${s.at}"]`) })).filter((s) => s.el));
      setI(0);
    }, 600);
    return () => clearTimeout(id);
  }, [run]);

  if (!run || !steps?.length) return null;
  const step = { ...steps[i], text: steps[i].text.replace('{close}', closeMinutes) };
  const last = i === steps.length - 1;
  const finish = () => { setSteps(null); call('settings:set', { tourDone: true }); };

  return (
    <TeachingPopover
      key={step.at}
      open
      onOpenChange={(_, d) => { if (!d.open) finish(); }}
      positioning={{ target: step.el, position: step.at === 'add' || step.at === 'upnext' ? 'below' : 'after' }}
      withArrow
      // The tour must never stop him working: keep the keyboard free for the rest of the app.
      trapFocus={false}
    >
      <TeachingPopoverSurface className={cls.surface} aria-label={`Tour step ${i + 1} of ${steps.length}: ${step.title}`}>
        <TeachingPopoverHeader>Quick tour · {i + 1} of {steps.length}</TeachingPopoverHeader>
        <TeachingPopoverBody>
          <TeachingPopoverTitle>{step.title}</TeachingPopoverTitle>
          <Text>{step.text}</Text>
        </TeachingPopoverBody>
        <TeachingPopoverFooter
          primary={{ children: last ? 'Get started' : 'Next', onClick: () => (last ? finish() : setI(i + 1)) }}
          secondary={last ? undefined : { children: 'Skip tour', onClick: finish }}
        />
      </TeachingPopoverSurface>
    </TeachingPopover>
  );
}
