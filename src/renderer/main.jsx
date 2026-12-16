import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { FluentProvider, webLightTheme, webDarkTheme } from '@fluentui/react-components';
import App from './App.jsx';
import Popup from './Popup.jsx';
import QuickAdd from './QuickAdd.jsx';
import './global.css';

const VIEWS = { main: App, popup: Popup, quick: QuickAdd };
const GLASS = new URLSearchParams(location.search).get('glass') === '1';
if (GLASS) document.documentElement.classList.add('glass');

// Windows 11's own faces; Segoe UI and system sans are the fallbacks.
const fonts = {
  fontFamilyBase: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif",
};
const light = { ...webLightTheme, ...fonts };
const dark = { ...webDarkTheme, ...fonts };

function Root() {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const [isDark, setDark] = useState(media.matches);
  useEffect(() => {
    const f = (e) => setDark(e.matches);
    media.addEventListener('change', f);
    return () => media.removeEventListener('change', f);
  }, []);
  const View = VIEWS[location.hash.slice(1)] ?? App;
  return (
    <FluentProvider theme={isDark ? dark : light} style={{ height: '100%', background: 'transparent' }}>
      <View />
    </FluentProvider>
  );
}

// Outside Electron (browser preview while designing) a demo bridge stands in.
(async () => {
  if (!window.nudge) (await import('./demoBridge.js')).installDemoBridge();
  createRoot(document.getElementById('root')).render(<Root />);
})();
