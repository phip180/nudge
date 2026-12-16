const fmt = (d) => d.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** Snooze options that make sense at this moment of the day. */
export function snoozeChoices(now) {
  const at = (days, h, m = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m);
  const list = [{ label: '1 hour', until: new Date(now.getTime() + 3600e3) }];
  if (now.getHours() < 13) list.push({ label: 'This afternoon', until: at(0, 14) });
  if (now.getHours() < 16) list.push({ label: 'End of day', until: at(0, 17) });
  list.push({ label: 'Tomorrow morning', until: at(1, 8, 30) });
  const toMonday = ((8 - now.getDay()) % 7) || 7;
  if (toMonday !== 1) list.push({ label: 'Next week', until: at(toMonday, 8, 30) });
  return list.map((c) => ({ ...c, hint: fmt(c.until) }));
}
