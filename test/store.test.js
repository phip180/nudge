import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore } from '../electron/store.js';
import { makeTask } from '../src/core/tasks.js';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'nudge-test-'));
console.error = () => {}; // the store logs recoveries; keep test output clean

test('tasks survive a reopen and leave no temp files', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  s.tasks.push(makeTask({ title: 'Audit' }));
  s.saveTasks();
  assert.equal(openStore(dir).tasks[0].title, 'Audit');
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
  assert.equal(fs.readdirSync(path.join(dir, 'backups')).length, 1);
});

test('corrupt tasks.json is kept aside and the latest backup is restored', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  s.tasks.push(makeTask({ title: 'Payroll' }));
  s.saveTasks();
  fs.writeFileSync(path.join(dir, 'tasks.json'), '{ half a fi');
  const again = openStore(dir);
  assert.equal(again.tasks[0].title, 'Payroll');
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('tasks.json.corrupt-')));
});

test('settings fall back to defaults and keep saved values', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  assert.equal(s.settings.nagMinutes, 60);
  s.settings.nagMinutes = 30;
  s.saveSettings();
  assert.equal(openStore(dir).settings.nagMinutes, 30);
  assert.equal(openStore(dir).settings.summaryTime, '08:00');
});

test('same-day backup keeps latest changes and rebuilds a missing main file', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  s.tasks.push(makeTask({ title: 'First' }));
  s.saveTasks();
  s.tasks.push(makeTask({ title: 'Last' }));
  s.saveTasks();
  fs.unlinkSync(path.join(dir, 'tasks.json'));
  assert.deepEqual(openStore(dir).tasks, s.tasks);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'tasks.json'))).tasks, s.tasks);
});

test('recovery skips malformed documents and ignores stray files', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  s.tasks.push(makeTask({ title: 'Real' }));
  s.saveTasks();
  fs.writeFileSync(path.join(dir, 'tasks.json'), '{"tasks":{}}');
  fs.writeFileSync(path.join(dir, 'backups', 'tasks-9999-01-01.json'), '{"tasks":[null]}');
  fs.writeFileSync(path.join(dir, 'backups', 'tasks-z.tmp'), '{"tasks":[]}');
  assert.deepEqual(openStore(dir).tasks, s.tasks);
});

test('no valid backup fails safely instead of starting empty', () => {
  const dir = tmpDir();
  const file = path.join(dir, 'tasks.json');
  fs.writeFileSync(file, 'null');
  assert.throws(() => openStore(dir), /No readable task list/);
  assert.equal(fs.readFileSync(file, 'utf8'), 'null');
});

test('invalid dates or duplicate ids cannot overwrite good data', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  const t = makeTask({ title: 'Keep' });
  s.tasks.push(t);
  s.saveTasks();
  s.tasks.push(t);
  assert.throws(() => s.saveTasks());
  assert.deepEqual(s.tasks, [t]);
  s.tasks[1] = makeTask({ title: 'Invalid', due: '2026-02-31' });
  assert.throws(() => s.saveTasks());
  assert.deepEqual(s.tasks, [t]);
  assert.deepEqual(openStore(dir).tasks, [t]);
});

test('unreadable settings keep automatic email disabled until reviewed', () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), '{');
  const store = openStore(dir);
  assert.ok(store.settingsDamaged);
  assert.equal(store.settings.emailEnabled, false);
});

test('backup rotation retains 14 dated snapshots and leaves unrelated files alone', () => {
  const dir = tmpDir();
  const s = openStore(dir);
  const backups = path.join(dir, 'backups');
  for (let i = 10; i < 25; i++) fs.writeFileSync(path.join(backups, 'tasks-2001-01-' + i + '.json'), '{}');
  fs.writeFileSync(path.join(backups, 'tasks-extra.json'), '{}');
  s.saveTasks();
  assert.equal(fs.readdirSync(backups).length, 15);
  assert.ok(fs.existsSync(path.join(backups, 'tasks-extra.json')));
  assert.ok(!fs.existsSync(path.join(backups, 'tasks-2001-01-11.json')));
});
