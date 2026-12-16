import { useCallback, useEffect, useState } from 'react';

export const call = (channel, ...args) => window.nudge.call(channel, ...args);

/** Live data from the main process plus a clock that moves every 30 s, so "late" labels stay true. */
export function useNudge() {
  const [data, setData] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const reload = useCallback(() => call('data:get').then((d) => { setData(d); setNow(new Date()); }), []);
  useEffect(() => {
    reload();
    const off = window.nudge.onChanged(reload);
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => { off(); clearInterval(timer); };
  }, [reload]);
  return { data, now, reload };
}
