import { app, dialog, BrowserWindow, Tray, Menu, ipcMain, powerMonitor, globalShortcut, nativeImage, nativeTheme, safeStorage, screen } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import updaterPkg from 'electron-updater';
import { openStore } from './store.js';
import { runHelper, explainError } from './windows-helpers.js';
import {
  makeTask, editTask, complete, isOpen, popupSelection, shouldNag, summaryDue, newlyOverdue, overdueMailKey, ymd, views,
} from '../src/core/tasks.js';
import { duplicateOf, duplicateMessage, resolveSuggestion } from '../src/core/patterns.js';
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
let popupClosedByAction = false, pendingPopup = false, checkingPresentation = false;
let lastTick = null;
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

async function showManualPopup() {
  if (!await showPopup('manual')) showMain();
}

async function showPopup(reason) {
  if (!popupTasks(store.tasks).length) { pendingPopup = false; return false; }
  if (process.platform === 'win32' && reason !== 'manual') {
    if (checkingPresentation) return false;
    checkingPresentation = true;
    try {
      const p = await runHelper('presenting', {}, 15_000);
      if (p.ok && p.busy) { pendingPopup = true; return false; }
    } finally {
      checkingPresentation = false;
    }
  }
  pendingPopup = false;
  if (quitting || !popupTasks(store.tasks).length) return false;
  if (reason === 'unlock') store.state.lastUnlockPopup = new Date().toISOString();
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
    if (!popupClosedByAction && !quitting) snoozePopup();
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
  quickWin.on('blur', () => { if (!checkingDuplicate) quickWin?.close(); });
  quickWin.on('closed', () => { quickWin = null; });
}

// ---------- task changes ----------

function popupTasks(tasks) {
  const { overdue, today } = popupSelection(tasks, new Date());
  return [...overdue, ...today];
}

function snoozePopup() {
  popupClosedByAction = true;
  snooze(popupTasks(store.tasks).map(t => t.id), store.settings.closeSnoozeMinutes);
}

function changed() {
  try {
    store.saveTasks();
  } catch (err) {
    dialog.showErrorBox('Nudge could not save this change', err.message);
    throw err;
  }
  for (const w of [mainWin, popupWin, quickWin]) w?.webContents.send('changed');
  refreshTray();
  if (popupWin && !popupClosedByAction && !popupTasks(store.tasks).length) {
    popupClosedByAction = true; popupWin.close();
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
  if (!(when > new Date())) return;
  const snoozedUntil = when.toISOString();
  for (const id of ids) {
    const task = find(id);
    if (task && isOpen(task)) patch(id, { snoozedUntil });
  }
  changed();
}

let checkingDuplicate = false;
function confirmDuplicate(candidate, action) {
  const match = duplicateOf(store.tasks, candidate);
  if (!match) return true;
  checkingDuplicate = true;
  try {
    return dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow() ?? mainWin, {
      type: 'question', title: 'Possible duplicate', message: duplicateMessage(match),
      detail: 'Keep both tasks?', buttons: ['Cancel', action], defaultId: 0, cancelId: 0,
    }) === 1;
  } finally {
    checkingDuplicate = false;
  }
}

function addTask(input) {
  const fields = typeof input === 'string' ? parseQuickAdd(input, new Date()) : input;
  if (!fields.title?.trim()) return null;
  if (fields.template) {
    const existing = store.tasks.find(t => isOpen(t) && t.template === fields.template);
    if (existing) return existing;
  }
  if (!fields.template && !confirmDuplicate(fields, 'Add anyway')) return null;
  const t = makeTask(fields);
  store.tasks.push(t);
  changed();
  return t;
}

// ---------- reminders ----------

async function sendMail(mail) {
  if (demoDir || !store.settings.emailEnabled) return { ok: false, error: 'Email is turned off.' };
  const r = await runHelper('send', { to: store.settings.emailTo, ...mail });
  store.state.lastMail = { at: new Date().toISOString(), ok: r.ok, error: r.ok ? null : explainError(r.error) };
  store.saveState();
  mainWin?.webContents.send('changed');
  return r;
}

// A slow Outlook call must never hold up the reminder clock.
let mailing = false;
async function checkMail() {
  if (mailing || demoDir || process.platform !== 'win32' || !store.settings.emailEnabled) return;
  const last = store.state.lastMail;
  const elapsed = Date.now() - Date.parse(last?.at);
  if (!last?.ok && elapsed >= 0 && elapsed < 5 * 60e3) return;
  mailing = true;
  try {
    const now = new Date();
    if (summaryDue(store.tasks, now, store.state.lastSummaryDay, store.settings)) {
      const r = await sendMail(summaryMail(store.tasks, now));
      if (!r.ok) return;
      store.state.lastSummaryDay = ymd(now);
      store.saveState();
    }
    const at = new Date();
    const newly = newlyOverdue(store.tasks, at);
    if (!newly.length || !store.settings.emailEnabled) return;
    const r = await sendMail(overdueMail(newly, store.tasks, at));
    if (r.ok) {
      for (const t of newly) {
        const current = find(t.id);
        if (current && overdueMailKey(current) === overdueMailKey(t)) patch(t.id, { overdueMailedFor: overdueMailKey(t) });
      }
      changed();
    }
  } catch (err) {
    console.error('Nudge mail failed', err);
  } finally {
    mailing = false;
  }
}

async function tick() {
  try {
    const now = new Date();
    const lastShown = store.state.lastShown ? new Date(store.state.lastShown) : null;
    // On restart, catch snoozes and timed reminders that expired while Nudge was closed.
    lastTick ??= lastShown && lastShown <= now ? lastShown : now;
    if (pendingPopup || shouldNag(store.tasks, now, { lastTick, lastShown }, store.settings)) await showPopup('nag');
    lastTick = now;
    refreshTray();
  } catch (err) {
    console.error('Nudge tick failed', err);
  }
}

function onUnlock() {
  const gap = store.settings.unlockGapMinutes * 60e3;
  const elapsed = Date.now() - Date.parse(store.state.lastUnlockPopup);
  if (elapsed >= 0 && elapsed < gap) return;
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
    { label: "Show today's nudge", click: () => showManualPopup() },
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
  if (!app.isPackaged || demoDir) return;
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
  if (process.platform !== 'win32' || demoDir) return setUpdateStatus({ state: 'error', error: 'Updates require the installed Windows app.' });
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
    platform: process.platform,
  }),
  'task:add': (input) => addTask(input),
  'task:pattern': (suggestion, accept) => {
    const tasks = resolveSuggestion(store.tasks, suggestion, accept);
    if (!tasks) return false;
    store.tasks = tasks;
    changed();
    return true;
  },
  'task:update': (id, fields, expectedDue) => {
    const t = find(id);
    if (!t || !isOpen(t) || t.due !== expectedDue) return false;
    const edited = editTask(t, fields);
    if ((edited.title !== t.title || edited.due !== t.due) &&
        !confirmDuplicate({ ...t, ...edited }, 'Save anyway')) return null;
    patch(id, edited); changed();
    return true;
  },
  // Star and checklist ticks: no reschedule, so a snooze stays in place.
  'task:mark': (id, { important, steps }) => {
    const f = {};
    if (typeof important === 'boolean') f.important = important;
    if (Array.isArray(steps)) f.steps = steps.map((x) => ({ id: String(x.id), text: String(x.text).slice(0, 500), done: !!x.done }));
    patch(id, f); changed();
  },
  'task:complete': (id, expectedDue) => {
    const t = find(id); if (!t) return;
    const { task, doneCopy } = complete(t, new Date(), expectedDue);
    if (task === t) return;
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
  'popup:dismiss': () => { if (popupWin) { snoozePopup(); popupWin?.close(); } },
  'popup:openMain': () => { if (popupWin) { snoozePopup(); popupWin?.close(); } showMain(); },
  'quick:close': () => quickWin?.close(),
  'settings:set': (fields) => { Object.assign(store.settings, fields); store.saveSettings(); applySystemSettings(); for (const w of [mainWin]) w?.webContents.send('changed'); },
  'outlook:test': async () => { const r = await sendMail(testMail()); return { ...r, error: r.ok ? null : explainError(r.error) }; },
  'outlook:whoami': async () => runHelper('whoami', {}, 30_000),
  'outlook:addSelected': async () => {
    const r = await runHelper('selected', {}, 30_000);
    if (!r.ok) return { ok: false, error: explainError(r.error) };
    const t = addTask({ title: r.subject || '(no subject)', mail: { entryId: r.entryId, storeId: r.storeId, from: r.from } });
    return t ? { ok: true, task: t } : null;
  },
  'outlook:open': async (mail) => { const r = await runHelper('open', mail, 30_000); return r.ok ? r : { ok: false, error: explainError(r.error) }; },
  'update:setToken': (token) => {
    store.state.updateToken = token ? safeStorage.encryptString(token).toString('base64') : null;
    store.saveState();
    mainWin?.webContents.send('changed');
  },
  'update:check': () => checkForUpdates(),
  'update:install': () => { quitting = true; autoUpdater.quitAndInstall(); },
};
for (const [channel, fn] of Object.entries(handlers)) ipcMain.handle(channel, (_e, ...args) => fn(...args));

// ---------- start ----------

// Jump-list entries start a second copy with a flag; the running copy acts on it.
app.on('second-instance', (_e, argv) => {
  if (argv.includes('--quick')) showQuickAdd();
  else if (argv.includes('--popup')) showManualPopup();
  else showMain();
});
app.on('window-all-closed', () => { /* stay in the tray */ });
app.on('before-quit', () => { quitting = true; });

app.whenReady().then(() => {
  try {
    store = openStore(demoDir || app.getPath('userData'));
  } catch (err) {
    dialog.showErrorBox('Nudge could not open your task list', err.message);
    app.quit();
    return;
  }
  if (store.restoredFrom || store.settingsDamaged) {
    const message = [
      store.restoredFrom && 'Tasks restored from ' + store.restoredFrom + '. Check for missing changes.',
      store.settingsDamaged && 'Settings could not be read. Check your email settings before turning reminders back on.',
    ].filter(Boolean).join('\n');
    dialog.showMessageBoxSync({ type: 'warning', title: 'Nudge recovery', message });
  }
  makeTray();
  if (!demoDir) setJumpList();
  applySystemSettings();
  powerMonitor.on('unlock-screen', onUnlock);
  setInterval(tick, TICK_MS);
  setInterval(checkMail, TICK_MS);
  checkMail();

  const atLogin = process.argv.includes('--login');
  if (process.argv.includes('--popup')) showManualPopup();
  else if (atLogin) setTimeout(() => showPopup('login'), 10_000);
  else {
    if (process.argv.includes('--quick')) showQuickAdd();
    else showMain();
    tick();
  }
});
