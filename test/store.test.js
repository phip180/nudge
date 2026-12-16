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
