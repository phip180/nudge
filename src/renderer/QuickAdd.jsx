import { useEffect, useState } from 'react';
import { Input, Caption1, makeStyles, tokens } from '@fluentui/react-components';
import { Add24Regular } from '@fluentui/react-icons';
import { call } from './useNudge.js';
import { ParsePreview } from './AddBox.jsx';

const useStyles = makeStyles({
  shell: {
    height: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalL, backgroundColor: tokens.colorNeutralBackground1,
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke1}`,
  },
  hint: { color: tokens.colorNeutralForeground3, display: 'flex', justifyContent: 'space-between' },
});

export default function QuickAdd() {
  const s = useStyles();
  const [text, setText] = useState('');
  const [now] = useState(() => new Date());
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape') call('quick:close'); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  const add = async () => {
    if (!text.trim()) return;
    await call('task:add', text);
    call('quick:close');
  };
  return (
    <div className={s.shell}>
      <Input
        size="large" autoFocus value={text} aria-label="New task"
        contentBefore={<Add24Regular />}
        placeholder="What do you need to do, and when?"
        onChange={(_, d) => setText(d.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') add(); }}
      />
      <ParsePreview text={text} now={now} />
      <Caption1 className={s.hint}><span>Enter to save</span><span>Esc to cancel</span></Caption1>
    </div>
  );
}
