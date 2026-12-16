import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { FluentProvider, webLightTheme, webDarkTheme } from '@fluentui/react-components';
import App from './App.jsx';
import Popup from './Popup.jsx';
import QuickAdd from './QuickAdd.jsx';
import './global.css';

const VIEWS = { main: App, popup: Popup, quick: QuickAdd };

function Root() {
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const [isDark, setDark] = useState(dark.matches);
  useEffect(() => {
    const f = (e) => setDark(e.matches);
    dark.addEventListener('change', f);
    return () => dark.removeEventListener('change', f);
  }, []);
  const View = VIEWS[location.hash.slice(1)] ?? App;
  return (
    <FluentProvider theme={isDark ? webDarkTheme : webLightTheme} style={{ height: '100%' }}>
      <View />
    </FluentProvider>
  );
}

// Outside Electron (browser preview while designing) a demo bridge stands in.
(async () => {
  if (!window.nudge) (await import('./demoBridge.js')).installDemoBridge();
  createRoot(document.getElementById('root')).render(<Root />);
})();
