import { useEffect, useState, useRef } from 'react';
import { Input, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { Add24Regular } from '@fluentui/react-icons';
import { call } from './useNudge.js';
import { ParsePreview } from './AddBox.jsx';

const useStyles = makeStyles({
  shell: {
    height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS,
    justifyContent: 'center', padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalL}`,
    border: '1px solid var(--nudge-layer-stroke)',
  },
  hint: { color: tokens.colorNeutralForeground3, display: 'flex', justifyContent: 'space-between' },
  input: { fontSize: tokens.fontSizeBase500, backgroundColor: 'var(--nudge-layer-strong)' },
  row: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacingHorizontalM, minHeight: '24px' },
});

export default function QuickAdd() {
  const s = useStyles();
  const [text, setText] = useState('');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') call('quick:close'); };
    window.addEventListener('keydown', f);
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => { clearInterval(timer); window.removeEventListener('keydown', f); };
  }, []);
  const saving = useRef(false);
  const add = async () => {
    if (saving.current || !text.trim()) return;
    saving.current = true;
    try { if (!await call('task:add', text)) return; }
    finally { saving.current = false; }
    call('quick:close');
  };
  return (
    <div className={s.shell}>
      <Input
        className={s.input} size="large" autoFocus value={text} aria-label="New task"
        contentBefore={<Add24Regular />}
        placeholder="What do you need to do, and when?"
        onChange={(_, d) => setText(d.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat && !e.nativeEvent.isComposing) add(); }}
      />
      <div className={s.row}>
        <ParsePreview text={text} now={now} />
        <Caption1 className={s.hint}>Enter to save · Esc to cancel</Caption1>
      </div>
    </div>
  );
}
