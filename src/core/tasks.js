// Pure task rules shared by the Electron main process and the screens.
// Dates are local calendar days as 'YYYY-MM-DD'; times are 'HH:MM' (24h) or null.

export const REPEATS = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];

export const DEFAULT_SETTINGS = {
  emailEnabled: true,
  emailTo: '',               // empty = his own Outlook address
  summaryTime: '08:00',
  nagMinutes: 60,            // repeat pop-up while something is overdue
  unlockGapMinutes: 15,      // at most one unlock pop-up per this many minutes
  closeSnoozeMinutes: 15,    // closing the pop-up with X snoozes this long
  quickAddShortcut: 'CommandOrControl+Alt+N',
  openAtLogin: true,
  theme: 'system',           // 'system' | 'light' | 'dark'
  tourDone: false,           // first-run tour shown and finished or skipped
};

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();

/** Moment the task is due: its time, or the very start of its day when it has none. */
export function dueAt(task) {
  if (!task.due) return null;
  const d = parseYmd(task.due);
  if (task.time) {
    const [h, m] = task.time.split(':').map(Number);
    d.setHours(h, m);
  }
  return d;
}

export const isOpen = (t) => !t.done && !t.deleted;

/** Timed task: late once its time passes. Date-only task: late from the next day. */
export function isOverdue(task, now) {
  if (!isOpen(task) || !task.due) return false;
  if (task.time) return dueAt(task) < now;
  return task.due < ymd(now);
}

export const isDueToday = (task, now) => isOpen(task) && task.due === ymd(now) && !isOverdue(task, now);

/** Whole days late (0 for a timed task late today). */
export function daysLate(task, now) {
  if (!isOverdue(task, now)) return 0;
  return Math.round((parseYmd(ymd(now)) - parseYmd(task.due)) / 864e5);
}

/** Next date for a repeating task. anchorDay keeps "the 31st" from drifting to the 28th forever. */
export function nextDue(due, repeat, anchorDay) {
  const d = parseYmd(due);
  switch (repeat) {
    case 'daily': d.setDate(d.getDate() + 1); break;
    case 'weekdays':
      do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6);
      break;
    case 'weekly': d.setDate(d.getDate() + 7); break;
    case 'monthly': {
      const day = anchorDay || d.getDate();
      const y = d.getFullYear(), m = d.getMonth() + 1;
      return ymd(new Date(y, m, Math.min(day, daysInMonth(y, m))));
    }
    case 'yearly': {
      const day = anchorDay || d.getDate();
      const y = d.getFullYear() + 1, m = d.getMonth();
      return ymd(new Date(y, m, Math.min(day, daysInMonth(y, m))));
    }
    default: throw new Error(`unknown repeat ${repeat}`);
  }
  return ymd(d);
}

let idCounter = 0;
export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${(idCounter++).toString(36)}`);

export function makeTask(fields, now = new Date()) {
  const stamp = now.toISOString();
  const t = {
    id: newId(), title: '', note: '', due: null, time: null, repeat: null, anchorDay: null,
    done: false, doneAt: null, deleted: false, snoozedUntil: null, mail: null, important: false, steps: [],
    overdueMailedFor: null, createdAt: stamp, updatedAt: stamp,
    ...fields,
  };
  if (t.repeat && t.due && !t.anchorDay) t.anchorDay = parseYmd(t.due).getDate();
  return t;
}

// A title or checklist edit must not restart reminders or shift a month-end anchor.
export function editTask(task, fields) {
  const { title, note, due, time, repeat, important, steps } = { ...task, ...fields };
  const edited = { title, note, due, time: due ? time : null, repeat: due ? repeat : null, important, steps };
  if (due !== task.due || edited.time !== task.time) {
    edited.snoozedUntil = null;
    edited.overdueMailedFor = null;
  }
  if (due !== task.due || edited.repeat !== task.repeat) {
    edited.anchorDay = edited.repeat ? parseYmd(due).getDate() : null;
  }
  return edited;
}

/**
 * Mark done. A repeating task moves to its next date on or after today (missed rounds are
 * skipped, he was already nagged about them) and a done copy is returned for the Done list.
 * Returns { task, doneCopy }.
 */
export function complete(task, now = new Date(), expectedDue = task.due) {
  if (!isOpen(task) || task.due !== expectedDue) return { task, doneCopy: null };
  const stamp = now.toISOString();
  if (!task.repeat || !task.due) {
    return { task: { ...task, done: true, doneAt: stamp, snoozedUntil: null, updatedAt: stamp }, doneCopy: null };
  }
  const today = ymd(now);
  let due = nextDue(task.due, task.repeat, task.anchorDay);
  while (due < today || (due === today && task.time && dueAt({ ...task, due }) < now)) due = nextDue(due, task.repeat, task.anchorDay);
  const doneCopy = { ...task, id: newId(), repeat: null, done: true, doneAt: stamp, snoozedUntil: null, createdAt: stamp, updatedAt: stamp };
  // Next round starts with a fresh checklist.
  const steps = (task.steps ?? []).map((x) => ({ ...x, done: false }));
  return { task: { ...task, due, steps, snoozedUntil: null, overdueMailedFor: null, updatedAt: stamp }, doneCopy };
}

/**
 * Uganda Revenue Authority monthly returns: due by the 15th of the month after the period
 * (ura.go.ug, "File a Tax Return"). Returns task fields for the next 15th on or after today.
 */
export function uraMonthlyReturns(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() + (now.getDate() > 15 ? 1 : 0), 15);
  const due = ymd(d);
  return [
    { title: 'File and pay PAYE return (URA)', template: 'ura-paye' },
    { title: 'File and pay withholding tax return (URA)', template: 'ura-wht' },
    { title: 'File VAT return and pay VAT (URA)', template: 'ura-vat' },
  ].map((t) => ({ ...t, due, repeat: 'monthly', anchorDay: 15, important: true, note: 'Due by the 15th for last month. Late filing attracts penalties and interest.' }));
}

export const isSnoozed = (t, now) => !!t.snoozedUntil && new Date(t.snoozedUntil) > now;

// Starred tasks lead their group; then earliest due.
const byDue = (a, b) => (!!b.important - !!a.important) || (dueAt(a) - dueAt(b)) || a.createdAt.localeCompare(b.createdAt);

/** What the pop-up shows: overdue first, then due today; snoozed ones are left out. */
export function popupSelection(tasks, now) {
  const open = tasks.filter(isOpen);
  const awake = open.filter((t) => !isSnoozed(t, now));
  const overdue = awake.filter((t) => isOverdue(t, now)).sort(byDue);
  const today = awake.filter((t) => isDueToday(t, now)).sort(byDue);
  const shown = new Set([...overdue, ...today].map((t) => t.id));
  return {
    overdue,
    today,
    restCount: open.filter((t) => !shown.has(t.id)).length,
    undatedCount: open.filter((t) => !t.due).length,
  };
}

/** Groups for the main window. */
export function views(tasks, now) {
  const open = tasks.filter(isOpen);
  const today = ymd(now);
  return {
    overdue: open.filter((t) => isOverdue(t, now)).sort(byDue),
    today: open.filter((t) => isDueToday(t, now)).sort(byDue),
    doneToday: tasks.filter((t) => t.done && !t.deleted && t.doneAt && ymd(new Date(t.doneAt)) === today)
      .sort((a, b) => b.doneAt.localeCompare(a.doneAt)),
    upcoming: open.filter((t) => t.due && t.due > today).sort((a, b) => a.due.localeCompare(b.due) || byDue(a, b)),
    inbox: open.filter((t) => !t.due).sort((a, b) => (!!b.important - !!a.important) || a.createdAt.localeCompare(b.createdAt)),
    done: tasks.filter((t) => t.done && !t.deleted).sort((a, b) => b.doneAt.localeCompare(a.doneAt)),
  };
}

/**
 * Should the pop-up appear on this scheduler tick?
 * state: { lastTick: Date, lastShown: Date|null }. Fires when a reminder time or a snooze
 * ends inside (lastTick, now], or when overdue tasks are visible and nagMinutes have passed.
 */
export function shouldNag(tasks, now, state, settings) {
  const sel = popupSelection(tasks, now);
  if (!sel.overdue.length && !sel.today.length) return false;
  const crossed = (d) => d && d > state.lastTick && d <= now;
  for (const t of [...sel.overdue, ...sel.today]) {
    if (t.time && crossed(dueAt(t))) return true;
    if (t.snoozedUntil && crossed(new Date(t.snoozedUntil))) return true;
  }
  if (sel.overdue.length) {
    if (!state.lastShown || state.lastShown > now) return true;
    return now - state.lastShown >= settings.nagMinutes * 60e3;
  }
  return false;
}

/** Tasks that just became overdue and have not been emailed for this due date yet. */
export const overdueMailKey = (t) => `${t.due} ${t.time ?? ''}`;
export function newlyOverdue(tasks, now) {
  return tasks.filter((t) => isOverdue(t, now) && t.overdueMailedFor !== overdueMailKey(t));
}

/** Morning summary is due once a day, after summaryTime, and only when there is something to say. */
export function summaryDue(tasks, now, lastSummaryDay, settings) {
  if (lastSummaryDay === ymd(now) || hm(now) < settings.summaryTime) return false;
  return tasks.some((t) => isOverdue(t, now) || isDueToday(t, now));
}

export function describeDue(task, now) {
  if (!task.due) return 'No date';
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const late = daysLate(task, now);
  if (isOverdue(task, now)) {
    if (late === 0) return `Late since ${task.time}`;
    return late === 1 ? '1 day late' : `${late} days late`;
  }
  let day;
  if (task.due === today) day = 'Today';
  else if (task.due === tomorrow) day = 'Tomorrow';
  else day = parseYmd(task.due).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return task.time ? `${day}, ${task.time}` : day;
}
