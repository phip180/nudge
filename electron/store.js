// Atomic JSON writes. Keep the latest save from each of the last 14 active days.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS, REPEATS, parseYmd, ymd } from '../src/core/tasks.js';

const KEEP_BACKUPS = 14;
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const snapshots = dir => fs.readdirSync(dir).filter(f => /^tasks-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();

function validTasks(doc) {
  if (!Array.isArray(doc?.tasks)) return false;
  const ids = new Set();
  for (const t of doc.tasks) {
    if (!t?.id || typeof t.id !== 'string' || ids.has(t.id) || typeof t.title !== 'string') return false;
    ids.add(t.id);
    if (typeof t.createdAt !== 'string' || (t.done && typeof t.doneAt !== 'string')) return false;
    if (t.due != null && (typeof t.due !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(t.due) || ymd(parseYmd(t.due)) !== t.due)) return false;
    if (t.time != null && (typeof t.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time))) return false;
    if (t.repeat && !REPEATS.includes(t.repeat)) return false;
    if (t.anchorDay != null && (!Number.isInteger(t.anchorDay) || t.anchorDay < 1 || t.anchorDay > 31)) return false;
    if (t.steps != null && (!Array.isArray(t.steps) || !t.steps.every(x => typeof x?.text === 'string'))) return false;
  }
  return true;
}

function writeAtomic(file, data) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { flush: true });
  fs.renameSync(tmp, file);
}

function readJson(file, valid = isObject, preserve = true) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!valid(data)) throw new SyntaxError('Unexpected Nudge data format');
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    if (!(err instanceof SyntaxError)) throw err;
    if (preserve) fs.copyFileSync(file, file + '.corrupt-' + Date.now());
    console.error('Nudge: unreadable JSON in', file);
    return null;
  }
}

export function openStore(dir) {
  const backups = path.join(dir, 'backups');
  fs.mkdirSync(backups, { recursive: true });
  const tasksFile = path.join(dir, 'tasks.json');
  const settingsFile = path.join(dir, 'settings.json');
  const stateFile = path.join(dir, 'state.json');

  let restoredFrom = null;
  let tasksDoc = readJson(tasksFile, validTasks);
  if (!tasksDoc) {
    const files = snapshots(backups).reverse();
    for (const name of files) {
      tasksDoc = readJson(path.join(backups, name), validTasks, false);
      if (tasksDoc) {
        writeAtomic(tasksFile, tasksDoc);
        restoredFrom = name;
        break;
      }
    }
    if (!tasksDoc && (files.length || fs.existsSync(tasksFile))) {
      throw new Error('No readable task list or backup in ' + dir);
    }
  }

  const settings = readJson(settingsFile);
  const settingsDamaged = !settings && fs.existsSync(settingsFile);
  // Task updates replace records, so a shallow snapshot suffices to undo a failed save.
  let saved = tasksDoc?.tasks ?? [];
  const store = {
    restoredFrom, settingsDamaged,
    tasks: saved.slice(),
    settings: { ...DEFAULT_SETTINGS, ...settings, ...(settingsDamaged ? { emailEnabled: false } : {}) },
    state: readJson(stateFile) ?? {},

    saveTasks() {
      const doc = { version: 1, tasks: store.tasks };
      try {
        if (!validTasks(doc)) throw new Error('Invalid task data');
        writeAtomic(tasksFile, doc);
        saved = store.tasks.slice();
      } catch (err) {
        store.tasks = saved.slice();
        throw err;
      }
      try {
        writeAtomic(path.join(backups, 'tasks-' + ymd(new Date()) + '.json'), doc);
        for (const old of snapshots(backups).slice(0, -KEEP_BACKUPS)) fs.rmSync(path.join(backups, old));
      } catch (err) {
        console.error('Nudge: saved tasks but backup failed', err);
      }
    },
    saveSettings() { writeAtomic(settingsFile, store.settings); },
    saveState() { writeAtomic(stateFile, store.state); },
  };
  return store;
}
