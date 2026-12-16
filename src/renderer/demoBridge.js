// Browser-only stand-in for the Electron bridge, with made-up demo tasks, so the screens
// can be opened and reviewed in a normal browser. Never used inside the app.
import { makeTask, editTask, isOpen, complete, ymd, DEFAULT_SETTINGS } from '../core/tasks.js';
import { duplicateOf, duplicateMessage, resolveSuggestion } from '../core/patterns.js';
import { parseQuickAdd } from '../core/quickadd.js';

export function installDemoBridge() {
  const now = new Date();
  const day = (n) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
  const doneAt = new Date(now.getTime() - 3600e3).toISOString();
  let tasks = [
    makeTask({ title: 'Sign off Q3 management accounts', due: day(-2) }),
    makeTask({ title: 'Call Musoke about the audit fieldwork dates', due: day(0), time: '09:00' }),
    makeTask({ title: 'Approve December payroll', due: day(0), time: '15:00', important: true }),
    makeTask({ title: 'Review VAT return draft', due: day(0), repeat: 'monthly', note: 'Draft from Sarah in shared drive.' }),
    makeTask({ title: 'Reply to bank on facility renewal', due: day(0), mail: { entryId: 'x', storeId: 'y', from: 'Stanbic Corporate' } }),
    makeTask({ title: 'Board pack: finance section', due: day(1), time: '10:00', steps: [
      { id: 's1', text: 'Cash-flow forecast', done: true }, { id: 's2', text: 'Variance commentary', done: false }, { id: 's3', text: 'CFO review', done: false }] }),
    makeTask({ title: 'PAYE return', due: day(4), repeat: 'monthly' }),
    makeTask({ title: 'Year-end stock count plan', due: day(9) }),
    makeTask({ title: 'Read new IFRS 18 summary' }),
    makeTask({ title: 'Book auditors’ closing meeting' }),
    makeTask({ title: 'Send bank reconciliations to CFO', due: day(0), done: true, doneAt }),
  ];
  const listeners = new Set();
  const changed = () => listeners.forEach((f) => f());
  const patch = (id, f) => { tasks = tasks.map((t) => (t.id === id ? { ...t, ...f } : t)); changed(); };
  let settings = { ...DEFAULT_SETTINGS };

  const confirmDuplicate = candidate => {
    const match = duplicateOf(tasks, candidate);
    return !match || window.confirm(duplicateMessage(match) + ' Keep both tasks?');
  };
  const handlers = {
    'data:get': () => ({
      tasks: tasks.filter((t) => !t.deleted), settings, version: '1.0.0', lastMail: null, hasUpdateToken: false,
      updateStatus: { state: 'idle' }, platform: 'demo',
    }),
    'task:add': (input) => {
      const t = makeTask(typeof input === 'string' ? parseQuickAdd(input) : input);
      if (!t.template && !confirmDuplicate(t)) return null;
      tasks.push(t); changed(); return t;
    },
    'task:pattern': (suggestion, accept) => {
      const next = resolveSuggestion(tasks, suggestion, accept);
      if (!next) return false;
      tasks = next; changed(); return true;
    },
    'task:update': (id, f, expectedDue) => {
      const task = tasks.find(t => t.id === id);
      if (!task || !isOpen(task) || task.due !== expectedDue) return false;
      const edited = editTask(task, f);
      if ((edited.title !== task.title || edited.due !== task.due) &&
          !confirmDuplicate({ ...task, ...edited })) return null;
      patch(id, edited);
      return true;
    },
    'task:mark': (id, f) => patch(id, f),
    'task:complete': (id, expectedDue) => {
      const { task, doneCopy } = complete(tasks.find((t) => t.id === id), new Date(), expectedDue);
      tasks = tasks.map((t) => (t.id === id ? task : t)).concat(doneCopy ? [doneCopy] : []);
      changed();
    },
    'task:reopen': (id) => patch(id, { done: false, doneAt: null }),
    'task:delete': (id) => patch(id, { deleted: true }),
    'task:restore': (id) => patch(id, { deleted: false }),
    'task:snooze': (ids, minutes, until) => {
      const when = (until ? new Date(until) : new Date(Date.now() + minutes * 60e3)).toISOString();
      ids.forEach((id) => patch(id, { snoozedUntil: when }));
    },
    'settings:set': (f) => { settings = { ...settings, ...f }; changed(); },
    'outlook:test': () => ({ ok: false, error: 'Demo: Outlook is only reachable in the Windows app.' }),
    'outlook:addSelected': () => ({ ok: false, error: 'Demo: Outlook is only reachable in the Windows app.' }),
    'outlook:open': () => ({ ok: false, error: 'Demo only.' }),
    'update:check': () => {}, 'update:setToken': () => {}, 'update:install': () => {},
    'popup:close': () => {}, 'popup:dismiss': () => {}, 'popup:openMain': () => {}, 'quick:close': () => {}, 'outlook:whoami': () => ({ ok: false }),
  };

  window.nudge = {
    call: async (channel, ...args) => handlers[channel](...args),
    onChanged: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    onUpdateStatus: () => () => {},
  };
}
