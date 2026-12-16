import { REPEATS, isOpen, makeTask, nextDue, parseYmd, ymd, hm } from './tasks.js';

// Keep names, numbers and word order. A different invoice number is a different task.
const titleKey = title => title.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

// Ignore optional articles only for warnings. Require a stricter match to infer repeats.
const duplicateKey = title => titleKey(title).replace(/ the /g, ' ');

export function duplicateOf(tasks, candidate) {
  const key = duplicateKey(candidate.title);
  return tasks.find(t => {
    if (!isOpen(t) || (candidate.id && t.id === candidate.id)) return false;
    if (candidate.mail?.entryId && t.mail?.entryId === candidate.mail.entryId &&
        candidate.mail.storeId === t.mail.storeId) return true;
    return key && duplicateKey(t.title) === key &&
      (!candidate.due || !t.due || t.due === candidate.due || t.repeat || candidate.repeat);
  });
}

export function duplicateMessage(task) {
  const date = task.due ? task.due + (task.time ? ' ' + task.time : '') : 'Inbox';
  return '“' + task.title + '” is already open (' + date + (task.repeat ? ', ' + task.repeat : '') + ').';
}

// Keep just the newest completion per calendar day for each title.
export function repeatSuggestion(tasks, now = new Date()) {
  const open = new Set();
  const groups = new Map();
  for (const t of tasks) {
    if (t.deleted) continue;
    const key = titleKey(t.title);
    if (!key) continue;
    if (isOpen(t)) { open.add(key); continue; }
    // Completed rounds of a series retain their anchor even when repeat is cleared.
    if (t.repeat || t.anchorDay || t.template || t.mail || !Number.isFinite(Date.parse(t.doneAt))) continue;
    const day = t.due || ymd(new Date(t.doneAt));
    if (!groups.has(key)) groups.set(key, new Map());
    const days = groups.get(key);
    if (!days.has(day) || days.get(day).doneAt < t.doneAt) days.set(day, t);
  }

  const today = ymd(now);
  for (const [key, days] of groups) {
    if (open.has(key) || days.size < 3) continue;
    const dates = [...days.keys()].sort();
    const [a, b, c] = dates.slice(-3);
    const last = days.get(c);
    if (last.repeatDismissed) continue;
    const anchorDay = Math.max(...[a, b, c].map(day => parseYmd(day).getDate()));
    // On consecutive workdays, retain an observed Friday-to-Monday gap.
    const recent = dates.slice(-6);
    const friday = recent.findIndex(date => parseYmd(date).getDay() === 5);
    const workweek = friday >= 0 && friday < recent.length - 1 &&
      recent.slice(friday + 1).every((date, i) => nextDue(recent[friday + i], 'weekdays') === date);
    const repeat = REPEATS.find(rule => {
      if (rule === 'daily' && workweek) return false;
      if (rule === 'weekdays' && [0, 6].includes(parseYmd(a).getDay())) return false;
      return nextDue(a, rule, anchorDay) === b && nextDue(b, rule, anchorDay) === c;
    });
    if (!repeat) continue;
    const due = nextDue(c, repeat, anchorDay);
    const time = last.time && days.get(a).time === last.time && days.get(b).time === last.time ? last.time : null;
    if (due < today || (due === today && time && time < hm(now))) continue;
    return { id: last.id, title: last.title, due, time, repeat, anchorDay };
  }
  return null;
}

// Recheck the history when the user acts. Another window may already have added it.
export function resolveSuggestion(tasks, suggestion, accept, now = new Date()) {
  if (typeof accept !== 'boolean') return null;
  const current = repeatSuggestion(tasks, now);
  if (!current || !Object.keys(current).every(k => current[k] === suggestion?.[k])) return null;
  const { id, ...fields } = current;
  const updated = tasks.map(t => t.id === id ? { ...t, repeatDismissed: true } : t);
  if (accept === true) updated.push(makeTask(fields, now));
  return updated;
}
