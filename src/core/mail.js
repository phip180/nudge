import { describeDue, popupSelection, views } from './tasks.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function rows(list, now, color) {
  return list.map((t) =>
    `<tr><td style="padding:6px 12px 6px 0;font:14px Segoe UI,Arial">${esc(t.title)}</td>` +
    `<td style="padding:6px 0;font:13px Segoe UI,Arial;color:${color};white-space:nowrap">${esc(describeDue(t, now))}</td></tr>`).join('');
}

function section(heading, list, now, color) {
  if (!list.length) return '';
  return `<h3 style="font:600 15px Segoe UI,Arial;margin:18px 0 4px">${esc(heading)} (${list.length})</h3>` +
    `<table style="border-collapse:collapse">${rows(list, now, color)}</table>`;
}

const wrap = (body) =>
  `<div style="font:14px Segoe UI,Arial;color:#242424">${body}` +
  `<p style="font:12px Segoe UI,Arial;color:#616161;margin-top:24px">Sent by Nudge on this computer. Mark tasks done in Nudge to stop these reminders.</p></div>`;

export function summaryMail(tasks, now) {
  const v = views(tasks, now);
  const n = v.overdue.length + v.today.length;
  const subject = v.overdue.length
    ? `Nudge: ${v.overdue.length} overdue, ${v.today.length} due today`
    : `Nudge: ${n} task${n === 1 ? '' : 's'} due today`;
  const body = wrap(`<p>Good morning. Here is what needs you today.</p>` +
    section('Overdue', v.overdue, now, '#c50f1f') + section('Due today', v.today, now, '#0f6cbd'));
  return { subject, html: body };
}

export function overdueMail(newly, tasks, now) {
  const subject = newly.length === 1 ? `Overdue: ${newly[0].title}` : `Nudge: ${newly.length} tasks are now overdue`;
  const stillOpen = popupSelection(tasks, now).overdue.filter((t) => !newly.includes(t));
  const body = wrap(section('Now overdue', newly, now, '#c50f1f') + section('Also still overdue', stillOpen, now, '#c50f1f'));
  return { subject, html: body };
}

export const testMail = () => ({
  subject: 'Nudge test email',
  html: wrap('<p>This is a test from Nudge. If you can read this, reminder emails will reach you.</p>'),
});
