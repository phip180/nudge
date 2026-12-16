const { contextBridge, ipcRenderer } = require('electron');

const CHANNELS = new Set([
  'data:get', 'task:add', 'task:pattern', 'task:update', 'task:mark', 'task:complete', 'task:reopen', 'task:delete', 'task:restore', 'task:snooze',
  'popup:close', 'popup:dismiss', 'popup:openMain', 'quick:close', 'settings:set', 'outlook:test', 'outlook:whoami',
  'outlook:addSelected', 'outlook:open', 'update:setToken', 'update:check', 'update:install',
]);

contextBridge.exposeInMainWorld('nudge', {
  call: (channel, ...args) => {
    if (!CHANNELS.has(channel)) throw new Error(`blocked channel ${channel}`);
    return ipcRenderer.invoke(channel, ...args);
  },
  onChanged: (cb) => { const f = () => cb(); ipcRenderer.on('changed', f); return () => ipcRenderer.off('changed', f); },
  onUpdateStatus: (cb) => { const f = (_e, s) => cb(s); ipcRenderer.on('update-status', f); return () => ipcRenderer.off('update-status', f); },
});
