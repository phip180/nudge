import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  nextDue, parseYmd, ymd, makeTask, editTask, complete, isOverdue, isDueToday, popupSelection,
  shouldNag, newlyOverdue, overdueMailKey, summaryDue, DEFAULT_SETTINGS, views, describeDue, uraMonthlyReturns,
} from '../src/core/tasks.js';
import { parseQuickAdd } from '../src/core/quickadd.js';
import { snoozeChoices } from '../src/renderer/snooze.js';

const at = (s) => new Date(s); // local time, e.g. '2026-12-16T10:00'
const NOW = at('2026-12-16T10:00');

test('monthly repeat keeps the 31st anchored', () => {
  assert.equal(nextDue('2026-01-31', 'monthly', 31), '2026-02-28');
  assert.equal(nextDue('2026-02-28', 'monthly', 31), '2026-03-31');
  assert.equal(nextDue('2028-01-31', 'monthly', 31), '2028-02-29');
  assert.equal(nextDue('2026-12-15', 'monthly', 15), '2027-01-15');
});

test('yearly repeat on 29 Feb falls to 28 Feb', () => {
  assert.equal(nextDue('2028-02-29', 'yearly', 29), '2029-02-28');
});

test('weekdays skip the weekend', () => {
  assert.equal(nextDue('2026-12-18', 'weekdays'), '2026-12-21'); // Fri -> Mon
});

const dayArb = fc.date({ min: new Date(2000, 0, 1), max: new Date(2090, 0, 1), noInvalidDate: true }).map(ymd);
const repeatArb = fc.constantFrom('daily', 'weekdays', 'weekly', 'monthly', 'yearly');

test('property: next date is always later, valid, and within its period', () => {
  fc.assert(fc.property(dayArb, repeatArb, (due, repeat) => {
    const anchor = parseYmd(due).getDate();
    const next = nextDue(due, repeat, anchor);
    assert.equal(ymd(parseYmd(next)), next, 'round-trips as a real date');
    assert.ok(next > due);
    const gap = (parseYmd(next) - parseYmd(due)) / 864e5;
    const max = { daily: 1.1, weekdays: 3.1, weekly: 7.1, monthly: 31.1, yearly: 366.1 }[repeat];
    assert.ok(gap <= max, `${repeat} gap ${gap}`);
    if (repeat === 'weekdays') assert.ok(![0, 6].includes(parseYmd(next).getDay()));
  }));
});

test('property: monthly chain never drifts below its anchor day when the month allows it', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 31 }), fc.integer({ min: 1, max: 40 }), (day, steps) => {
    let d = ymd(new Date(2026, 0, Math.min(day, 31)));
    for (let i = 0; i < steps; i++) {
      d = nextDue(d, 'monthly', day);
      const dt = parseYmd(d);
      const dim = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      assert.equal(dt.getDate(), Math.min(day, dim));
    }
  }));
});

test('overdue: date-only tasks are late from the next day, timed tasks after their time', () => {
  assert.equal(isOverdue(makeTask({ due: '2026-12-16' }), NOW), false);
  assert.equal(isDueToday(makeTask({ due: '2026-12-16' }), NOW), true);
  assert.equal(isOverdue(makeTask({ due: '2026-12-15' }), NOW), true);
  assert.equal(isOverdue(makeTask({ due: '2026-12-16', time: '09:30' }), NOW), true);
  assert.equal(isOverdue(makeTask({ due: '2026-12-16', time: '11:00' }), NOW), false);
  assert.equal(isOverdue(makeTask({ due: '2026-12-15', done: true }), NOW), false);
});

test('completing a repeating task moves it forward and leaves a done copy', () => {
  const t = makeTask({ title: 'VAT return', due: '2026-10-15', repeat: 'monthly' });
  const { task, doneCopy } = complete(t, NOW);
  assert.equal(task.due, '2027-01-15'); // Nov and Dec rounds already missed: skipped
  assert.equal(task.done, false);
  assert.equal(doneCopy.done, true);
  assert.notEqual(doneCopy.id, t.id);
});

test('completing a plain task marks it done', () => {
  const { task, doneCopy } = complete(makeTask({ due: '2026-12-16' }), NOW);
  assert.equal(task.done, true);
  assert.equal(doneCopy, null);
});

test('pop-up shows overdue then today, hides snoozed, counts the rest', () => {
  const tasks = [
    makeTask({ title: 'late', due: '2026-12-14' }),
    makeTask({ title: 'today', due: '2026-12-16' }),
    makeTask({ title: 'snoozed', due: '2026-12-16', snoozedUntil: at('2026-12-16T11:00').toISOString() }),
    makeTask({ title: 'later', due: '2026-12-20' }),
    makeTask({ title: 'nodate' }),
    makeTask({ title: 'done', due: '2026-12-10', done: true, doneAt: NOW.toISOString() }),
  ];
  const sel = popupSelection(tasks, NOW);
  assert.deepEqual(sel.overdue.map((t) => t.title), ['late']);
  assert.deepEqual(sel.today.map((t) => t.title), ['today']);
  assert.equal(sel.restCount, 3); // snoozed, later, nodate
  assert.equal(sel.undatedCount, 1);
});

test('nag: fires when a reminder time passes, then every nagMinutes while overdue', () => {
  const s = DEFAULT_SETTINGS;
  const tasks = [makeTask({ due: '2026-12-16', time: '10:00' })];
  const tick = (now, lastTick, lastShown) => shouldNag(tasks, at(now), { lastTick: at(lastTick), lastShown: lastShown && at(lastShown) }, s);
  assert.equal(tick('2026-12-16T09:59', '2026-12-16T09:58:30', null), false, 'not yet due');
  assert.equal(tick('2026-12-16T10:00', '2026-12-16T09:59:40', '2026-12-16T09:00'), true, 'reminder time crossed');
  assert.equal(tick('2026-12-16T10:30', '2026-12-16T10:29:30', '2026-12-16T10:00'), false, 'only 30 min since last');
  assert.equal(tick('2026-12-16T11:00', '2026-12-16T10:59:30', '2026-12-16T10:00'), true, '60 min since last');
});

test('nag: a due-today task with no time does not repeat-nag', () => {
  const tasks = [makeTask({ due: '2026-12-16' })];
  assert.equal(shouldNag(tasks, NOW, { lastTick: at('2026-12-16T09:59:30'), lastShown: null }, DEFAULT_SETTINGS), false);
});

test('nag: snooze ending brings the pop-up back', () => {
  const tasks = [makeTask({ due: '2026-12-16', snoozedUntil: at('2026-12-16T10:00').toISOString() })];
  assert.equal(shouldNag(tasks, NOW, { lastTick: at('2026-12-16T09:59:30'), lastShown: at('2026-12-16T09:45') }, DEFAULT_SETTINGS), true);
});

test('overdue email goes once per due date', () => {
  const t = makeTask({ due: '2026-12-15' });
  assert.equal(newlyOverdue([t], NOW).length, 1);
  const mailed = { ...t, overdueMailedFor: overdueMailKey(t) };
  assert.equal(newlyOverdue([mailed], NOW).length, 0);
  const { task: moved } = complete({ ...mailed, repeat: 'daily', anchorDay: 15 }, NOW);
  assert.equal(newlyOverdue([moved], at('2026-12-18T10:00')).length, 1, 'next round can mail again');
});

test('morning summary: once a day, after the set time, only with something due', () => {
  const s = DEFAULT_SETTINGS;
  const tasks = [makeTask({ due: '2026-12-16' })];
  assert.equal(summaryDue(tasks, at('2026-12-16T07:59'), null, s), false);
  assert.equal(summaryDue(tasks, at('2026-12-16T08:00'), null, s), true);
  assert.equal(summaryDue(tasks, at('2026-12-16T09:00'), '2026-12-16', s), false);
  assert.equal(summaryDue([makeTask({ due: '2026-12-20' })], NOW, null, s), false);
});

test('views group tasks for the main window', () => {
  const v = views([
    makeTask({ title: 'a', due: '2026-12-15' }),
    makeTask({ title: 'b', due: '2026-12-16' }),
    makeTask({ title: 'c', due: '2026-12-17' }),
    makeTask({ title: 'd' }),
    makeTask({ title: 'e', done: true, doneAt: NOW.toISOString() }),
    makeTask({ title: 'f', deleted: true, due: '2026-12-15' }),
  ], NOW);
  assert.deepEqual(Object.fromEntries(Object.entries(v).map(([k, l]) => [k, l.map((t) => t.title).join('')])),
    { overdue: 'a', today: 'b', doneToday: 'e', upcoming: 'c', inbox: 'd', done: 'e' });
});

test('describeDue reads naturally', () => {
  assert.equal(describeDue(makeTask({ due: '2026-12-13' }), NOW), '3 days late');
  assert.equal(describeDue(makeTask({ due: '2026-12-16', time: '09:00' }), NOW), 'Late since 09:00');
  assert.equal(describeDue(makeTask({ due: '2026-12-16', time: '15:00' }), NOW), 'Today, 15:00');
  assert.equal(describeDue(makeTask({ due: '2026-12-17' }), NOW), 'Tomorrow');
});

test('quick add reads dates, times and repeats out of the text', () => {
  assert.deepEqual(parseQuickAdd('Call Musoke about audit Friday 3pm', NOW),
    { title: 'Call Musoke about audit', due: '2026-12-18', time: '15:00', repeat: null });
  assert.deepEqual(parseQuickAdd('Pay PAYE tomorrow', NOW), { title: 'Pay PAYE', due: '2026-12-17', time: null, repeat: null });
  assert.deepEqual(parseQuickAdd('Team meeting at 2:30', NOW), { title: 'Team meeting', due: '2026-12-16', time: '14:30', repeat: null });
  assert.deepEqual(parseQuickAdd('Review accounts', NOW), { title: 'Review accounts', due: null, time: null, repeat: null });
  assert.deepEqual(parseQuickAdd('VAT return every month', NOW), { title: 'VAT return', due: '2026-12-16', time: null, repeat: 'monthly' });
  assert.deepEqual(parseQuickAdd('Check bank feeds daily 9am', NOW).repeat, 'daily');
  assert.deepEqual(parseQuickAdd('Pay WHT 15th of next month every month', NOW),
    { title: 'Pay WHT', due: '2027-01-15', time: null, repeat: 'monthly' });
  assert.equal(parseQuickAdd('Pay WHT on the 15th', NOW).due, '2027-01-15', '15th already passed this month');
  assert.equal(parseQuickAdd('Payroll on the 28th', NOW).due, '2026-12-28');
  assert.deepEqual(parseQuickAdd('Board call the 20th at 10am', NOW), { title: 'Board call', due: '2026-12-20', time: '10:00', repeat: null });
  assert.equal(parseQuickAdd('File return 5/1', NOW).due, '2027-01-05', 'day first');
  assert.deepEqual(parseQuickAdd('Audit call the 20th at 2:30', NOW), { title: 'Audit call', due: '2026-12-20', time: '14:30', repeat: null });
});

test('starred tasks lead their group', () => {
  const v = views([
    makeTask({ title: 'early', due: '2026-12-16', time: '11:30' }),
    makeTask({ title: 'star', due: '2026-12-16', time: '17:00', important: true }),
    makeTask({ title: 'plain' }),
    makeTask({ title: 'starInbox', important: true }),
  ], NOW);
  assert.deepEqual(v.today.map((t) => t.title), ['star', 'early']);
  assert.deepEqual(v.inbox.map((t) => t.title), ['starInbox', 'plain']);
});

test('repeating task starts its next round with a fresh checklist', () => {
  const t = makeTask({ title: 'Month-end close', due: '2026-12-16', repeat: 'monthly',
    steps: [{ id: '1', text: 'Bank recs', done: true }, { id: '2', text: 'Accruals', done: false }] });
  const { task, doneCopy } = complete(t, NOW);
  assert.equal(task.due, '2027-01-16');
  assert.ok(task.steps.every((x) => !x.done));
  assert.equal(doneCopy.steps[0].done, true);
});

test('URA monthly returns land on the next 15th', () => {
  assert.equal(uraMonthlyReturns(at('2026-12-16T10:00'))[0].due, '2027-01-15');
  assert.equal(uraMonthlyReturns(at('2026-12-15T10:00'))[0].due, '2026-12-15');
  assert.equal(uraMonthlyReturns(at('2026-12-03T10:00'))[0].due, '2026-12-15');
  const r = uraMonthlyReturns(NOW);
  assert.equal(r.length, 3);
  assert.ok(r.every((x) => x.repeat === 'monthly' && x.anchorDay === 15));
});

test('quick add preserves explicit dates, 24-hour times and title words', () => {
  assert.equal(parseQuickAdd('File 15th March 2027', NOW).due, '2027-03-15');
  assert.equal(parseQuickAdd('File March 5th', NOW).title, 'File');
  assert.equal(parseQuickAdd('Call Friday at 2:30', NOW).due, '2026-12-18');
  assert.equal(parseQuickAdd('Call at midnight', NOW).time, '00:00');
  assert.equal(parseQuickAdd('Check in', NOW).title, 'Check in');
  assert.equal(parseQuickAdd('Log in tomorrow', NOW).title, 'Log in');
  assert.equal(parseQuickAdd('Call at noon', NOW).title, 'Call');
});

test('property: explicit HH:MM survives quick add unchanged', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 23 }), fc.integer({ min: 0, max: 59 }), (h, m) => {
    const time = [h, m].map((n) => String(n).padStart(2, '0')).join(':');
    assert.equal(parseQuickAdd('Call tomorrow at ' + time, NOW).time, time);
  }));
});

test('quick add schedules named weekdays, skips weekends and preserves monthly intent', () => {
  assert.deepEqual(parseQuickAdd('Call every Friday 3pm', NOW),
    { title: 'Call', due: '2026-12-18', time: '15:00', repeat: 'weekly' });
  assert.equal(parseQuickAdd('Call every weekday', at('2026-12-19T12:00')).due, '2026-12-21');
  const feb = at('2026-02-01T09:00');
  const t = makeTask(parseQuickAdd('Close books on the 31st every month', feb));
  assert.equal(t.due, '2026-02-28');
  assert.equal(complete(t, feb).task.due, '2026-03-31');
});

test('upcoming days stay chronological with stars first within a day', () => {
  const tasks = ['17', '20', '17'].map((day, i) => makeTask({ title: String(i), due: '2026-12-' + day, important: i > 0 }));
  assert.deepEqual(views(tasks, NOW).upcoming.map(t => t.title), ['2', '0', '1']);
});

test('late timed repeats skip expired slots and stale completions cannot advance twice', () => {
  const t = makeTask({ due: '2026-12-15', time: '09:00', repeat: 'daily' });
  const { task } = complete(t, NOW);
  assert.equal(task.due, '2026-12-17');
  assert.equal(complete(task, NOW, t.due).doneCopy, null);
  assert.equal(complete(task, NOW, t.due).task, task);
  assert.equal(complete({ ...t, time: '11:00' }, NOW).task.due, '2026-12-16');
  assert.equal(complete({ ...t, deleted: true }, NOW).doneCopy, null);
});

test('edits preserve reminder state and original anchor until rescheduled', () => {
  const t = makeTask({ due: '2026-02-28', repeat: 'monthly', anchorDay: 31,
    snoozedUntil: NOW.toISOString(), overdueMailedFor: '2026-02-28 ' });
  const edited = { ...t, ...editTask(t, { title: 'Changed', id: 'ignored', done: true }) };
  assert.deepEqual(edited, { ...t, title: 'Changed' });
  const moved = editTask(t, { due: '2026-03-10' });
  assert.equal(moved.anchorDay, 10);
  assert.equal(moved.snoozedUntil, null);
  assert.equal(moved.overdueMailedFor, null);
  assert.equal(editTask(t, { due: null }).repeat, null);
});

test('clock rollback cannot silence overdue reminders', () => {
  const state = { lastTick: NOW, lastShown: at('2026-12-17T09:00') };
  assert.ok(shouldNag([makeTask({ due: '2026-12-01' })], NOW, state, DEFAULT_SETTINGS));
});

test('same weekday respects office time and explicit next-week requests', () => {
  assert.equal(parseQuickAdd('Call every Wednesday 2:30', NOW).due, '2026-12-16');
  assert.equal(parseQuickAdd('Call next Wednesday 2:30', NOW).due, '2026-12-23');
  assert.equal(parseQuickAdd('Call every Wednesday 2:30', at('2026-12-16T15:00')).due, '2026-12-23');
  assert.equal(parseQuickAdd('Pay on the 15th of January', NOW).title, 'Pay');
  assert.equal(parseQuickAdd('Pay by the 15th', NOW).title, 'Pay');
});

test('property: late completion produces one future occurrence and keeps its history', () => {
  fc.assert(fc.property(
    fc.constantFrom('daily', 'weekdays', 'weekly', 'monthly', 'yearly'),
    fc.integer({ min: 1, max: 800 }),
    fc.integer({ min: 0, max: 23 }),
    (repeat, days, hour) => {
      const due = ymd(new Date(2026, 11, 16 - days));
      const time = String(hour).padStart(2, '0') + ':15';
      const original = makeTask({ due, time, repeat });
      const { task, doneCopy } = complete(original, NOW);
      assert.ok(task.due > '2026-12-16' || (task.due === '2026-12-16' && task.time > '10:00'));
      assert.equal(task.time, time);
      assert.equal(task.id, original.id);
      assert.equal(doneCopy.due, due);
      assert.equal(doneCopy.repeat, null);
      assert.equal(doneCopy.doneAt, NOW.toISOString());
      assert.equal(complete(task, NOW, due).doneCopy, null);
    }
  ));
});

test('snooze options are distinct and in the future for every weekday and hour', () => {
  for (let day = 1; day <= 7; day++) {
    for (let hour = 0; hour < 24; hour++) {
      const now = new Date(2026, 11, day, hour);
      const times = snoozeChoices(now).map(x => x.until.getTime());
      assert.ok(times.every(t => t > now));
      assert.equal(new Set(times).size, times.length);
    }
  }
});
