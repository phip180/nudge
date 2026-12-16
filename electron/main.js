import { app, BrowserWindow, Tray, Menu, ipcMain, powerMonitor, globalShortcut, nativeImage, nativeTheme, safeStorage, screen } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import updaterPkg from 'electron-updater';
import { openStore } from './store.js';
import { runHelper, explainError } from './windows-helpers.js';
import {
  makeTask, complete, popupSelection, shouldNag, summaryDue, newlyOverdue, overdueMailKey, ymd, views,
} from '../src/core/tasks.js';
import { parseQuickAdd } from '../src/core/quickadd.js';
import { summaryMail, overdueMail, testMail } from '../src/core/mail.js';

const { autoUpdater } = updaterPkg;
const here = path.dirname(fileURLToPath(import.meta.url));
const ICON = path.join(here, '..', 'build', 'icon.png');
const OVERDUE_BADGE = path.join(here, '..', 'build', 'overdue.png');
const TICK_MS = 30_000;
// --demo-dir=<dir>: run against a scratch data folder (used for screenshots and testing).
const demoDir = process.argv.find((a) => a.startsWith('--demo-dir='))?.slice(11);

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('com.phip180.nudge');

let store, tray, mainWin = null, popupWin = null, quickWin = null;
let popupShownIds = [], popupClosedByAction = false, pendingPopup = false;
let lastTick = new Date();
let quitting = false;

// ---------- windows ----------

// Windows 11 22H2+ (build 22621) draws real Mica/Acrylic behind the window; elsewhere the
// screens paint their own soft background.
const GLASS = process.platform === 'win32' && Number(os.release().split('.')[2]) >= 22621;
const material = (kind) => (GLASS ? { backgroundMaterial: kind, backgroundColor: '#00000000' } : {});
// Borderless windows: on Windows keep the native frame (rounded corners, shadow) and hide only the title bar.
const baseColor = () => (nativeTheme.shouldUseDarkColors ? '#202020' : '#f3f3f3');
const borderless = process.platform === 'win32' ? { titleBarStyle: 'hidden' } : { frame: false };

function load(win, view) {
  win.loadFile(path.join(here, '..', 'dist', 'index.html'), { hash: view, query: GLASS ? { glass: '1' } : {} });
}

function showMain() {
  if (!mainWin) {
    mainWin = new BrowserWindow({
      width: 980, height: 700, minWidth: 720, minHeight: 480, show: false, icon: ICON, title: 'Nudge',
      autoHideMenuBar: true, backgroundColor: baseColor(), ...material('mica'),
      webPreferences: { preload: path.join(here, 'preload.cjs') },
    });
    load(mainWin, 'main');
    mainWin.once('ready-to-show', () => { mainWin.show(); refreshTray(); });
    // Closing the window keeps Nudge running in the tray; it must keep nagging.
    mainWin.on('close', (e) => { if (!quitting) { e.preventDefault(); mainWin.hide(); } });
  } else {
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show();
    mainWin.focus();
  }
}

async function showPopup(reason) {
  const sel = popupSelection(store.tasks, new Date());
  if (!sel.overdue.length && !sel.today.length) return false;
  if (process.platform === 'win32' && reason !== 'manual') {
    const p = await runHelper('presenting', {}, 15_000);
    if (p.ok && p.busy) { pendingPopup = true; return false; } // try again next tick
  }
  pendingPopup = false;
  popupShownIds = [...sel.overdue, ...sel.today].map((t) => t.id);
  store.state.lastShown = new Date().toISOString();
  store.saveState();
  if (popupWin) {
    popupWin.webContents.send('changed');
    popupWin.show(); popupWin.focus(); popupWin.flashFrame(true);
    return true;
  }
  const { workArea } = screen.getPrimaryDisplay();
  const width = 520, height = Math.min(640, workArea.height - 80);
  popupWin = new BrowserWindow({
    width, height, x: workArea.x + Math.round((workArea.width - width) / 2), y: workArea.y + Math.round((workArea.height - height) / 2),
    ...borderless, resizable: false, minimizable: false, maximizable: false, skipTaskbar: false, alwaysOnTop: true,
    show: false, icon: ICON, title: 'Nudge', backgroundColor: baseColor(), ...material('acrylic'),
    webPreferences: { preload: path.join(here, 'preload.cjs') },
  });
  popupWin.setAlwaysOnTop(true, 'pop-up-menu');
  load(popupWin, 'popup');
  popupClosedByAction = false;
  popupWin.once('ready-to-show', () => { popupWin.show(); popupWin.focus(); popupWin.flashFrame(true); });
  popupWin.on('close', () => {
    // Closed without choosing (X, Alt+F4): everything shown comes back after a short snooze.
    if (!popupClosedByAction && !quitting) snooze(popupShownIds, store.settings.closeSnoozeMinutes);
  });
  popupWin.on('closed', () => { popupWin = null; });
  return true;
}

function showQuickAdd() {
  if (quickWin) { quickWin.show(); quickWin.focus(); return; }
  const { workArea } = screen.getPrimaryDisplay();
  quickWin = new BrowserWindow({
    width: 560, height: 132, x: workArea.x + Math.round((workArea.width - 560) / 2), y: workArea.y + Math.round(workArea.height * 0.22),
    ...borderless, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false, icon: ICON,
    backgroundColor: baseColor(), ...material('acrylic'),
    webPreferences: { preload: path.join(here, 'preload.cjs') },
  });
  load(quickWin, 'quick');
  quickWin.once('ready-to-show', () => { quickWin.show(); quickWin.focus(); });
  quickWin.on('blur', () => quickWin?.close());
  quickWin.on('closed', () => { quickWin = null; });
}

// ---------- task changes ----------

function changed() {
  store.saveTasks();
  for (const w of [mainWin, popupWin, quickWin]) w?.webContents.send('changed');
  refreshTray();
  if (popupWin) {
    const sel = popupSelection(store.tasks, new Date());
    if (!sel.overdue.length && !sel.today.length) { popupClosedByAction = true; popupWin.close(); }
  }
}

const find = (id) => store.tasks.find((t) => t.id === id);
function patch(id, fields) {
  const i = store.tasks.findIndex((t) => t.id === id);
  if (i < 0) return;
  store.tasks[i] = { ...store.tasks[i], ...fields, updatedAt: new Date().toISOString() };
}

function snooze(ids, minutes, until) {
  const when = until ? new Date(until) : new Date(Date.now() + minutes * 60e3);
  for (const id of ids) patch(id, { snoozedUntil: when.toISOString() });
  changed();
}

function addTask(input) {
  const fields = typeof input === 'string' ? parseQuickAdd(input, new Date()) : input;
  if (!fields.title?.trim()) return null;
  const t = makeTask(fields);
  store.tasks.push(t);
  changed();
  return t;
}

// ---------- reminders ----------

async function sendMail(mail) {
  if (!store.settings.emailEnabled) return { ok: false, error: 'Email is turned off.' };
  const r = await runHelper('send', { to: store.settings.emailTo, ...mail });
  store.state.lastMail = { at: new Date().toISOString(), ok: r.ok, error: r.ok ? null : explainError(r.error) };
  store.saveState();
  return r;
}

let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const now = new Date();
    const lastShown = store.state.lastShown ? new Date(store.state.lastShown) : null;
    if (pendingPopup || shouldNag(store.tasks, now, { lastTick, lastShown }, store.settings)) await showPopup('nag');
    lastTick = now;

    if (store.settings.emailEnabled && process.platform === 'win32') {
      if (summaryDue(store.tasks, now, store.state.lastSummaryDay, store.settings)) {
        const r = await sendMail(summaryMail(store.tasks, now));
        if (r.ok) { store.state.lastSummaryDay = ymd(now); store.saveState(); }
      }
      const newly = newlyOverdue(store.tasks, now);
      if (newly.length) {
        const r = await sendMail(overdueMail(newly, store.tasks, now));
        if (r.ok) { for (const t of newly) patch(t.id, { overdueMailedFor: overdueMailKey(t) }); changed(); }
      }
    }
    refreshTray();
  } catch (err) {
    console.error('Nudge tick failed', err);
  } finally {
    ticking = false;
  }
}

function onUnlock() {
  const gap = store.settings.unlockGapMinutes * 60e3;
  const last = store.state.lastUnlockPopup ? new Date(store.state.lastUnlockPopup) : 0;
  if (Date.now() - last < gap) return;
  store.state.lastUnlockPopup = new Date().toISOString();
  showPopup('unlock');
}

// ---------- tray ----------

function refreshTray() {
  if (!tray) return;
  const v = views(store.tasks, new Date());
  const left = v.overdue.length + v.today.length;
  tray.setToolTip(left ? `Nudge: ${v.overdue.length} overdue, ${v.today.length} due today` : 'Nudge: nothing due today');
  if (!mainWin) return;
  mainWin.setTitle(left ? `Nudge (${left})` : 'Nudge');
  // Taskbar: red badge while anything is overdue; the button fills as today's tasks get done.
  if (process.platform === 'win32') {
    mainWin.setOverlayIcon(v.overdue.length ? nativeImage.createFromPath(OVERDUE_BADGE) : null, v.overdue.length ? `${v.overdue.length} overdue` : '');
  }
  const total = left + v.doneToday.length;
  mainWin.setProgressBar(left && total ? v.doneToday.length / total : -1, { mode: v.overdue.length ? 'error' : 'normal' });
}

function setJumpList() {
  if (process.platform !== 'win32') return;
  app.setUserTasks([
    { program: process.execPath, arguments: '--quick', title: 'Quick add', description: 'Add a task', iconPath: process.execPath, iconIndex: 0 },
    { program: process.execPath, arguments: '--popup', title: "Today's nudge", description: 'Show what needs you today', iconPath: process.execPath, iconIndex: 0 },
  ]);
}

function makeTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Nudge', click: showMain },
    { label: 'Quick add…', click: showQuickAdd },
    { label: "Show today's nudge", click: () => showPopup('manual') },
    { type: 'separator' },
    { label: 'Quit Nudge', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showMain);
  refreshTray();
}

// ---------- settings that touch the system ----------

function applySystemSettings() {
  // 'system' follows Windows; 'light'/'dark' force every Nudge window (CSS prefers-color-scheme follows this).
  nativeTheme.themeSource = ['light', 'dark'].includes(store.settings.theme) ? store.settings.theme : 'system';
  if (!GLASS) for (const w of [mainWin, popupWin, quickWin]) w?.setBackgroundColor(baseColor());
  globalShortcut.unregisterAll();
  try { globalShortcut.register(store.settings.quickAddShortcut, showQuickAdd); } catch (err) {
    console.error('Shortcut not registered', err);
  }
  if (!app.isPackaged) return;
  if (process.platform === 'linux') linuxAutostart(store.settings.openAtLogin);
  else app.setLoginItemSettings({ openAtLogin: store.settings.openAtLogin, args: ['--login'] });
}

// Electron's login items do nothing on Linux: use the freedesktop autostart folder.
function linuxAutostart(on) {
  const file = path.join(os.homedir(), '.config', 'autostart', 'nudge.desktop');
  const exe = process.env.APPIMAGE || process.execPath;
  if (!on) { fs.rmSync(file, { force: true }); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `[Desktop Entry]\nType=Application\nName=Nudge\nExec="${exe}" --login\nIcon=nudge\nX-GNOME-Autostart-enabled=true\n`);
}

// ---------- updates (private GitHub releases, token entered on his PC) ----------

function updateToken() {
  const enc = store.state.updateToken;
  if (!enc || !safeStorage.isEncryptionAvailable()) return null;
  try { return safeStorage.decryptString(Buffer.from(enc, 'base64')); } catch { return null; }
}

let updateStatus = { state: 'idle' };
function setUpdateStatus(s) { updateStatus = s; mainWin?.webContents.send('update-status', s); }

autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on('update-available', (i) => setUpdateStatus({ state: 'downloading', version: i.version }));
autoUpdater.on('update-not-available', () => setUpdateStatus({ state: 'current', version: app.getVersion() }));
autoUpdater.on('update-downloaded', (i) => setUpdateStatus({ state: 'ready', version: i.version }));
autoUpdater.on('error', (e) => setUpdateStatus({ state: 'error', error: e.message }));

async function checkForUpdates() {
  if (!app.isPackaged) return setUpdateStatus({ state: 'error', error: 'Updates only work in the installed app.' });
  const token = updateToken();
  if (!token) return setUpdateStatus({ state: 'error', error: 'Paste the GitHub access token first.' });
  autoUpdater.setFeedURL({ provider: 'github', owner: 'phip180', repo: 'nudge', private: true, token });
  setUpdateStatus({ state: 'checking' });
  try { await autoUpdater.checkForUpdates(); } catch (e) { setUpdateStatus({ state: 'error', error: e.message }); }
}

// ---------- IPC ----------

const handlers = {
  'data:get': () => ({
    tasks: store.tasks.filter((t) => !t.deleted), settings: store.settings, version: app.getVersion(),
    lastMail: store.state.lastMail ?? null, hasUpdateToken: !!store.state.updateToken, updateStatus,
    popupIds: popupShownIds, platform: process.platform,
  }),
  'task:add': (input) => addTask(input),
  'task:update': (id, fields) => { patch(id, { ...fields, snoozedUntil: null, overdueMailedFor: null }); changed(); },
  // Star and checklist ticks: no reschedule, so a snooze stays in place.
  'task:mark': (id, { important, steps }) => {
    const f = {};
    if (typeof important === 'boolean') f.important = important;
    if (Array.isArray(steps)) f.steps = steps.map((x) => ({ id: String(x.id), text: String(x.text).slice(0, 500), done: !!x.done }));
    patch(id, f); changed();
  },
  'task:complete': (id) => {
    const t = find(id); if (!t) return;
    const { task, doneCopy } = complete(t);
    patch(id, task);
    if (doneCopy) store.tasks.push(doneCopy);
    changed();
  },
  'task:reopen': (id) => { patch(id, { done: false, doneAt: null }); changed(); },
  'task:delete': (id) => { patch(id, { deleted: true }); changed(); },
  'task:restore': (id) => { patch(id, { deleted: false }); changed(); },
  'task:snooze': (ids, minutes, until) => snooze(ids, minutes, until),
  'popup:close': () => { popupClosedByAction = true; popupWin?.close(); },
  // X button and Esc: everything shown comes back after a short snooze.
  'popup:dismiss': () => { popupClosedByAction = true; snooze(popupShownIds, store.settings.closeSnoozeMinutes); popupWin?.close(); },
  'popup:openMain': () => { popupClosedByAction = true; snooze(popupShownIds, store.settings.closeSnoozeMinutes); popupWin?.close(); showMain(); },
  'quick:close': () => quickWin?.close(),
  'settings:set': (fields) => { Object.assign(store.settings, fields); store.saveSettings(); applySystemSettings(); for (const w of [mainWin]) w?.webContents.send('changed'); },
  'outlook:test': async () => { const r = await sendMail(testMail()); return { ...r, error: r.ok ? null : explainError(r.error) }; },
  'outlook:whoami': async () => runHelper('whoami', {}, 30_000),
  'outlook:addSelected': async () => {
    const r = await runHelper('selected', {}, 30_000);
    if (!r.ok) return { ok: false, error: explainError(r.error) };
    const t = addTask({ title: r.subject || '(no subject)', mail: { entryId: r.entryId, storeId: r.storeId, from: r.from } });
    return { ok: true, task: t };
  },
  'outlook:open': async (mail) => { const r = await runHelper('open', mail, 30_000); return r.ok ? r : { ok: false, error: explainError(r.error) }; },
  'update:setToken': (token) => {
    store.state.updateToken = token ? safeStorage.encryptString(token).toString('base64') : null;
    store.saveState();
  },
  'update:check': () => checkForUpdates(),
  'update:install': () => { quitting = true; autoUpdater.quitAndInstall(); },
};
for (const [channel, fn] of Object.entries(handlers)) ipcMain.handle(channel, (_e, ...args) => fn(...args));

// ---------- start ----------

// Jump-list entries start a second copy with a flag; the running copy acts on it.
app.on('second-instance', (_e, argv) => {
  if (argv.includes('--quick')) showQuickAdd();
  else if (argv.includes('--popup')) showPopup('manual');
  else showMain();
});
app.on('window-all-closed', () => { /* stay in the tray */ });
app.on('before-quit', () => { quitting = true; });

app.whenReady().then(() => {
  store = openStore(demoDir || app.getPath('userData'));
  makeTray();
  setJumpList();
  applySystemSettings();
  powerMonitor.on('unlock-screen', onUnlock);
  setInterval(tick, TICK_MS);

  const atLogin = process.argv.includes('--login');
  if (atLogin) setTimeout(() => showPopup('login'), 10_000); // let the desktop settle first
  else showMain();
  if (process.argv.includes('--popup')) showPopup('manual');
  if (process.argv.includes('--quick')) showQuickAdd();
  tick();
});
