// Talks to classic Outlook (COM automation) and Windows through powershell.exe.
// Input goes in as base64 JSON in an environment variable, never pasted into the script,
// so task text cannot break or inject into the PowerShell code.
import { execFile } from 'node:child_process';

const PRELUDE = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$in = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:NUDGE_INPUT)) | ConvertFrom-Json
function Done($obj) { $obj | ConvertTo-Json -Compress -Depth 4; exit 0 }
function Outlook {
  try { return New-Object -ComObject Outlook.Application }
  catch { throw 'OUTLOOK_UNAVAILABLE' }
}
function MyAddress($o) {
  $entry = $o.Session.CurrentUser.AddressEntry
  $ex = $entry.GetExchangeUser()
  if ($ex) { return $ex.PrimarySmtpAddress }
  return $entry.Address
}
try {
`;
const POSTLUDE = String.raw`
} catch { Done @{ ok = $false; error = "$($_.Exception.Message)" } }
`;

const SCRIPTS = {
  send: String.raw`
  $o = Outlook
  $m = $o.CreateItem(0)
  $to = $in.to
  if (-not $to) { $to = MyAddress $o }
  $m.To = $to
  $m.Subject = $in.subject
  $m.HTMLBody = $in.html
  $m.Send()
  Done @{ ok = $true; to = $to }`,

  whoami: String.raw`
  Done @{ ok = $true; address = (MyAddress (Outlook)) }`,

  selected: String.raw`
  $o = Outlook
  $ex = $o.ActiveExplorer()
  if (-not $ex -or $ex.Selection.Count -lt 1) { Done @{ ok = $false; error = 'NO_SELECTION' } }
  $item = $ex.Selection.Item(1)
  Done @{ ok = $true; subject = $item.Subject; entryId = $item.EntryID; storeId = $item.Parent.StoreID; from = $item.SenderName }`,

  open: String.raw`
  $o = Outlook
  $o.Session.GetItemFromID($in.entryId, $in.storeId).Display()
  Done @{ ok = $true }`,

  // SHQueryUserNotificationState: 2 busy (full screen), 3 full-screen game/video, 4 presentation mode.
  presenting: String.raw`
  Add-Type -Namespace Nudge -Name Shell -MemberDefinition '[DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int state);'
  $s = 0
  [void][Nudge.Shell]::SHQueryUserNotificationState([ref]$s)
  Done @{ ok = $true; busy = ($s -in 2,3,4); state = $s }`,
};

const toBase64Utf16 = (s) => Buffer.from(s, 'utf16le').toString('base64');

export function runHelper(name, input = {}, timeoutMs = 60_000) {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, error: 'WINDOWS_ONLY' });
  const script = PRELUDE + SCRIPTS[name] + POSTLUDE;
  return new Promise((resolve) => {
    execFile('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', toBase64Utf16(script)],
      {
        env: { ...process.env, NUDGE_INPUT: Buffer.from(JSON.stringify(input)).toString('base64') },
        timeout: timeoutMs, windowsHide: true,
      },
      (err, stdout) => {
        const line = String(stdout).trim().split(/\r?\n/).pop();
        try { return resolve(JSON.parse(line)); } catch { /* fall through */ }
        resolve({ ok: false, error: err?.message || `Unexpected output: ${line}` });
      });
  });
}

/** Plain-English reason for the Settings screen. */
export function explainError(error) {
  if (error === 'OUTLOOK_UNAVAILABLE') return 'Could not reach classic Outlook. If he uses the "New Outlook", emails cannot be sent this way.';
  if (error === 'NO_SELECTION') return 'Select an email in Outlook first.';
  if (error === 'WINDOWS_ONLY') return 'Only works on Windows.';
  return error;
}
