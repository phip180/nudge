import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { makeTask, ymd, complete } from '../src/core/tasks.js';
import { duplicateOf, repeatSuggestion, resolveSuggestion } from '../src/core/patterns.js';

const now = new Date(2026, 1, 28, 10);
const task = fields => makeTask({ title: 'Pay invoice 42', ...fields }, now);
const history = (...dates) => dates.map(due => task({ due, done: true, doneAt: new Date(due + 'T09:00').toISOString() }));

test('duplicate matches normalized open titles, respecting dates, numbers and task identity', () => {
  const t = task({ due: '2026-03-01' });
  assert.equal(duplicateOf([t], task({ title: ' PAY—invoice  42! ' })), t);
  assert.equal(duplicateOf([t], task({ title: 'Pay invoice 43' })), undefined);
  assert.equal(duplicateOf([t], t), undefined);
  assert.equal(duplicateOf([t], task({ due: '2026-03-02' })), undefined);
  assert.equal(duplicateOf([{ ...t, done: true }, { ...t, deleted: true }], task()), undefined);
  assert.ok(duplicateOf([{ ...t, repeat: 'daily' }], task({ due: '2026-03-02' })));
});

test('same Outlook message is detected even with a changed subject', () => {
  const mail = { entryId: 'abc', storeId: 'inbox' };
  const t = task({ mail });
  assert.equal(duplicateOf([t], task({ title: 'Renamed', mail })), t);
  assert.equal(duplicateOf([t], task({ title: 'Renamed', mail: { ...mail, storeId: 'other' } })), undefined);
});

test('property: different invoice references stay distinct', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 999999 }), n => {
    const t = task({ title: 'Invoice #' + n });
    assert.equal(duplicateOf([t], task({ title: 'INVOICE  ' + n })), t);
    assert.equal(duplicateOf([t], task({ title: 'Invoice ' + (n + 1) })), undefined);
  }));
});

test('recognizes each repeat calendar and recovers the original month end', () => {
  for (const [rule, dates, due] of [
    ['daily', ['2026-02-25', '2026-02-26', '2026-02-27'], '2026-02-28'],
    ['weekdays', ['2026-02-19', '2026-02-20', '2026-02-23'], '2026-02-24'],
    ['weekly', ['2026-02-13', '2026-02-20', '2026-02-27'], '2026-03-06'],
    ['monthly', ['2025-12-31', '2026-01-31', '2026-02-28'], '2026-03-31'],
    ['yearly', ['2024-02-29', '2025-02-28', '2026-02-28'], '2027-02-28'],
  ]) {
    const suggestion = repeatSuggestion(history(...dates).reverse(), new Date(dates[2] + 'T14:00'));
    assert.equal(suggestion.repeat, rule);
    assert.equal(suggestion.due, due);
  }
});

test('requires three distinct days without open, automated, stale or irregular work', () => {
  const dates = history('2026-02-13', '2026-02-20', '2026-02-27');
  for (const tasks of [dates.slice(1), [...dates, task()], [dates[0], dates[1], dates[1]],
    history('2026-02-10', '2026-02-21', '2026-02-27'),
    ...[{ deleted: true }, { mail: {} }, { anchorDay: 13 }, { template: 'template' }]
      .map(fields => [{ ...dates[0], ...fields }, ...dates.slice(1)])]) {
    assert.equal(repeatSuggestion(tasks, now), null);
  }
  assert.equal(repeatSuggestion(dates, new Date(2026, 3, 1)), null);
});

test('undated tasks use local completion days and dismissal survives reloading', () => {
  const tasks = history('2026-02-13', '2026-02-20', '2026-02-27').map(t => ({ ...t, due: null }));
  const s = repeatSuggestion(tasks, now);
  assert.equal(s.repeat, 'weekly');
  const dismissed = resolveSuggestion(tasks, s, false, now);
  assert.equal(dismissed.length, 3);
  assert.equal(repeatSuggestion(JSON.parse(JSON.stringify(dismissed)), now), null);
});

test('acceptance creates only one series, preserves history and refuses stale suggestions', () => {
  const tasks = history('2025-12-31', '2026-01-31', '2026-02-28').map(t => ({ ...t, time: '12:00', note: 'old' }));
  const s = repeatSuggestion(tasks, now);
  const next = resolveSuggestion(tasks, s, true, now);
  assert.equal(next.length, 4);
  assert.equal(next[3].time, '12:00');
  assert.equal(next[3].note, '');
  assert.equal(next[3].anchorDay, 31);
  assert.equal(complete(next[3], now).task.due, '2026-04-30');
  assert.equal(resolveSuggestion(next, s, true, now), null);
  assert.equal(resolveSuggestion([...tasks, task()], s, true, now), null);
  assert.equal(resolveSuggestion(tasks, { ...s, due: '2026-04-01' }, true, now), null);
  tasks[0].time = '15:00';
  assert.equal(repeatSuggestion(tasks, now).time, null);
});

test('property: weekly schedules stay on the same local day across daylight saving', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 1500 }), offset => {
    const day = n => new Date(2024, 0, 1 + offset + 7 * n, 12);
    const tasks = history(...[0, 1, 2].map(i => ymd(day(i))));
    assert.equal(repeatSuggestion(tasks, day(2)).due, ymd(day(3)));
  }));
});

test('optional articles trigger a warning without merging distinct task histories', () => {
  assert.ok(duplicateOf([task({ title: 'Review the VAT return' })], { title: 'Review VAT return' }));
  const tasks = history('2026-02-13', '2026-02-20', '2026-02-27');
  tasks[1].title = 'Pay the invoice 42';
  assert.equal(repeatSuggestion(tasks, now), null);
});

test('Friday to Monday evidence keeps a workweek from switching to daily on Friday', () => {
  const tasks = history('2026-02-20', '2026-02-23', '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27');
  assert.equal(repeatSuggestion(tasks, now).due, '2026-03-02');
});
