# Nudge

A Windows to-do list that keeps nudging until tasks are done.

- One list: **Today** (overdue first), **Upcoming**, **Inbox** (no date yet), **Done**.
- A pop-up when you sign in or unlock the computer, showing what is overdue and due today. It has to be answered: **Done**, **Snooze**, or **Open Nudge**. Closing it brings it back after 15 minutes.
- While something is overdue, the pop-up comes back every hour. It waits while you are presenting or in a full-screen app.
- Emails through **classic Outlook** on the same computer: a morning summary and one email when a task becomes overdue.
- **Ctrl + Alt + N** from anywhere opens quick add. Type plain words: `Call Musoke about the audit Friday 3pm`, `VAT return on the 15th every month`, `Board pack 5/1` (day first).
- **From Outlook**: select an email in Outlook, click the button in Nudge, and it becomes a task linked to that email.
- All data stays on this computer, in `%APPDATA%\Nudge` (`tasks.json`, latest save for each of the last 14 active days in `backups\`). No cloud account.

## Duplicate warnings and repeat suggestions in 1.3.0

Nudge checks open tasks when you add a task, import an Outlook message, or change a title or due date. It ignores case, punctuation, extra spaces and an optional “the” between words. Distinct dates are allowed for separate one-off tasks. Reimporting the same Outlook message also triggers a warning. Choose **Cancel** to keep the original or **Add anyway** to keep both.

Today and Done can suggest a repeating task after three completed one-off tasks with matching titles on distinct regularly spaced dates. Nudge uses the due date, or the local completion date for undated tasks. It checks for daily, weekday, weekly, monthly and yearly patterns. The time carries over only when all three times match. Existing open tasks with the same title, deleted tasks, Outlook imports, templates and completed repeat rounds do not generate a new series.

**Set repeat** creates a fresh task for the displayed date. It leaves completed tasks in Done and excludes old notes and checklists. **Dismiss** hides that suggestion until new history appears. These checks run entirely on your computer.

## Reminder rules in 1.2.2

- Quick add understands `Call every Friday 3pm`. Use `06:30` for early morning. Nudge reads an ambiguous `2:30` as 14:30.
- Completing a late repeat skips times already past. An untimed occurrence due today stays on the list. Monthly repeats keep their original day through shorter months.
- Changing a name, note or checklist keeps existing snoozes and email history. Changing the due date or time resets them. Snooze applies to today's and overdue tasks. Closing a pop-up leaves earlier individual snoozes alone.
- If Outlook fails, automatic email waits five minutes before retrying. Pop-ups continue independently.
- If the main task file is missing or damaged, Nudge tries the newest readable dated backup and reports recovery. If no saved copy can be read, it stops instead of replacing the list. Damaged settings disable email until reviewed.

## Install (no admin rights needed)

1. Download `Nudge-Setup-x.y.z.exe` from the latest release of this repository.
2. Run it. Windows SmartScreen may warn because the installer is not code-signed: **More info → Run anyway**.
3. Nudge installs for this user only, starts, and from then on starts at sign-in. Its icon sits by the clock.

## First run on the office PC: checklist

1. **Settings → Send a test email.** It should arrive in your inbox. If Nudge says it could not reach classic Outlook, this PC uses *New Outlook*, which cannot be automated this way (email and "From Outlook" stay off).
2. If Outlook asks whether to allow a program to send email, note it: it depends on the antivirus status of the PC.
3. Select an email in Outlook → in Nudge, **From Outlook** → then the envelope button on the new task should open that email.
4. Lock (Win + L) and unlock: the pop-up appears if anything is due.
5. Sign out and back in: Nudge starts and shows the pop-up.
6. Start a PowerPoint slideshow with an overdue task: no pop-up until the slideshow ends.
7. Ctrl + Alt + N from another program opens quick add.
8. **Settings → Updates**: paste the GitHub token (below), then **Check for updates**.

## Updates

The repository is private, so the app needs a **fine-grained GitHub token** with read access to this one repository:

GitHub → Settings → Developer settings → Fine-grained tokens → Generate. Repository access: only `nudge`. Permissions: **Contents: Read-only**. Paste it into Nudge → Settings → Updates. It is stored encrypted with Windows' own per-user encryption, never in the code.

Releasing a new version (on the developer machine):

```bash
# 1. raise "version" in package.json, then:
npm run dist:win
gh release create v1.0.1 release/Nudge-Setup-1.0.1.exe release/Nudge-Setup-1.0.1.exe.blockmap release/latest.yml -R phip180/nudge --title "Nudge 1.0.1" --notes "What changed"
```

Then on his PC: Settings → Check for updates → Restart and update.

## On the developer's Linux laptop

Nudge also runs as a normal app here (no Outlook, so no emails). Installed in `~/Apps/Nudge`, menu entry `~/.local/share/applications/nudge.desktop`, starts at login via `~/.config/autostart/nudge.desktop`, data in `~/.config/Nudge`. The in-app update button is Windows-only; to update here:

```bash
cd ~/nudge && git pull && npx vite build && npx electron-builder --linux dir --x64 --publish never -c.directories.output=release/$(node -p "require('./package.json').version") && pkill -x nudge; rm -rf ~/Apps/Nudge && cp -r release/$(node -p "require('./package.json').version")/linux-unpacked ~/Apps/Nudge && setsid ~/Apps/Nudge/nudge >/dev/null 2>&1 &
```

**One-time sandbox fix (Ubuntu 24.04+).** Ubuntu blocks Electron's sandbox for apps outside system folders, so a menu launch crashes with `FATAL: The SUID sandbox helper binary was found, but is not configured correctly`. Allow it once with an AppArmor rule (keeps the sandbox on, and survives updates because it follows the path):

```bash
printf 'abi <abi/4.0>,\ninclude <tunables/global>\n\nprofile nudge /home/phip180/Apps/Nudge/nudge flags=(unconfined) {\n  userns,\n  include if exists <local/nudge>\n}\n' > /var/tmp/nudge-apparmor && pkexec sh -c 'install -m 644 /var/tmp/nudge-apparmor /etc/apparmor.d/nudge && apparmor_parser -r /etc/apparmor.d/nudge'
```

If Nudge moves to another folder, change the path in `/etc/apparmor.d/nudge` and run the `apparmor_parser -r` line again.

## Develop

Requires Node 22+.

```bash
npm install
npm test            # rules, dates, repeats, storage (node:test + fast-check)
npm run dev         # build the screens and start the app (uses your real data folder)
npx electron . --demo-dir=/some/empty/folder --popup   # scratch data, show the pop-up at once
npx vite            # screens only in a browser, with made-up demo tasks
npm run dist:win    # Windows installer into release/ (works from Linux too)
```

Layout:

- `src/core/` — pure rules: due/overdue, repeats, what the pop-up shows, when to nag, quick-add parsing, email content. Shared by the app and the screens; covered by tests.
- `electron/main.js` — tray, windows, scheduler (30 s tick), login/unlock pop-ups, emails, updates.
- `electron/store.js` — JSON storage, atomic writes, daily backups, corrupt-file recovery.
- `electron/windows-helpers.js` — PowerShell + Outlook COM: send mail, read the selected email, open an email, detect presentation mode. Input goes in as base64 JSON through an environment variable, never pasted into the script.
- `src/renderer/` — React + Fluent UI v9 screens: main window, pop-up, quick add.

Design notes and decisions: the project's notes vault, `Projects/Nudge/`.
