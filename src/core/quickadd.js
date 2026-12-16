import * as chrono from 'chrono-node';
import { ymd, hm } from './tasks.js';

const REPEAT_WORDS = [
  [/\b(every ?day|daily)\b/i, 'daily'],
  [/\b(every ?weekday|weekdays)\b/i, 'weekdays'],
  [/\b(every ?week|weekly)\b/i, 'weekly'],
  [/\b(every ?month|monthly)\b/i, 'monthly'],
  [/\b(every ?year|yearly|annually)\b/i, 'yearly'],
];

/**
 * "Call Musoke about audit Friday 3pm every week" ->
 * { title: 'Call Musoke about audit', due: '2026-12-18', time: '15:00', repeat: 'weekly' }
 */
export function parseQuickAdd(text, now = new Date()) {
  let title = text.trim();
  let repeat = null;
  for (const [re, value] of REPEAT_WORDS) {
    if (re.test(title)) { repeat = value; title = title.replace(re, ' '); break; }
  }
  let due = null, time = null;
  // "the 15th", "15th of next month": chrono misses these, and accountants say them all the time.
  const ord = title.match(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)(?:\s+of\s+(this|next)\s+month)?\b/i);
  if (ord && Number(ord[1]) >= 1 && Number(ord[1]) <= 31) {
    const day = Number(ord[1]);
    const pick = (offset) => {
      const y = now.getFullYear(), m = now.getMonth() + offset;
      return new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
    };
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let d = ord[2]?.toLowerCase() === 'next' ? pick(1) : pick(0);
    if (!ord[2] && d < today) d = pick(1);
    due = ymd(d);
    title = title.slice(0, ord.index) + ' ' + title.slice(ord.index + ord[0].length);
  }
  // en.GB reads 5/1 as 5 January (day first), as in Uganda.
  const [hit] = chrono.en.GB.parse(title, now, { forwardDate: true });
  if (hit && !(due && !hit.start.isCertain('hour'))) {
    const d = hit.start.date();
    if (due) { const [y, m, dd] = due.split('-').map(Number); d.setFullYear(y, m - 1, dd); }
    if (hit.start.isCertain('hour')) {
      // "at 2:30" with no am/pm: office hours, so read small hours as afternoon.
      if (!hit.start.isCertain('meridiem') && d.getHours() < 7) {
        d.setHours(d.getHours() + 12);
        // chrono pushed 02:30 to tomorrow; 14:30 may still be ahead today.
        if (!hit.start.isCertain('day') && !ord) {
          d.setFullYear(now.getFullYear(), now.getMonth(), now.getDate());
          if (d < now) d.setDate(d.getDate() + 1);
        }
      }
      time = hm(d);
    }
    due = ymd(d);
    title = title.slice(0, hit.index) + ' ' + title.slice(hit.index + hit.text.length);
  }
  title = title.replace(/\s+/g, ' ').replace(/\s+(on|at|by|due|in)$/i, '').trim();
  if (repeat && !due) due = ymd(now);
  return { title: title || text.trim(), due, time, repeat };
}
