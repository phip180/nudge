// JSON file storage. Writes go to a temp file then rename, so a crash or power cut
// never leaves a half-written tasks.json. One backup per day, last 14 kept.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, ymd } from '../src/core/tasks.js';

const KEEP_BACKUPS = 14;

function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    // Corrupt file: keep it for inspection, never overwrite it silently.
    const keep = `${file}.corrupt-${Date.now()}`;
    fs.copyFileSync(file, keep);
    console.error(`Nudge: ${file} unreadable, kept as ${keep}`, err);
    return null;
  }
}

export function openStore(dir) {
  fs.mkdirSync(path.join(dir, 'backups'), { recursive: true });
  const tasksFile = path.join(dir, 'tasks.json');
  const settingsFile = path.join(dir, 'settings.json');
  const stateFile = path.join(dir, 'state.json');

  let tasksDoc = readJson(tasksFile, { version: 1, tasks: [] });
  if (tasksDoc === null) tasksDoc = restoreLatestBackup(dir) ?? { version: 1, tasks: [] };

  const store = {
    tasks: tasksDoc.tasks,
    settings: { ...DEFAULT_SETTINGS, ...(readJson(settingsFile, {}) ?? {}) },
    // Scheduler memory: last summary day, last pop-up time, etc.
    state: readJson(stateFile, {}) ?? {},

    saveTasks() {
      writeAtomic(tasksFile, { version: 1, tasks: store.tasks });
      backupOncePerDay(dir, tasksFile);
    },
    saveSettings() { writeAtomic(settingsFile, store.settings); },
    saveState() { writeAtomic(stateFile, store.state); },
  };
  return store;
}

function backupOncePerDay(dir, tasksFile) {
  const backups = path.join(dir, 'backups');
  const today = path.join(backups, `tasks-${ymd(new Date())}.json`);
  if (fs.existsSync(today)) return;
  fs.copyFileSync(tasksFile, today);
  const all = fs.readdirSync(backups).filter((f) => /^tasks-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
  for (const old of all.slice(0, -KEEP_BACKUPS)) fs.rmSync(path.join(backups, old));
}

function restoreLatestBackup(dir) {
  const backups = path.join(dir, 'backups');
  const all = fs.readdirSync(backups).filter((f) => f.startsWith('tasks-')).sort().reverse();
  for (const f of all) {
    const doc = readJson(path.join(backups, f), null);
    if (doc?.tasks) { console.error(`Nudge: restored tasks from ${f}`); return doc; }
  }
  return null;
}
