---
version: 1
slug: "src-renderer-app-jsx"
primary_target: "src/renderer/App.jsx"
related_targets: []
---

# Nudge app screens

Mode: Operate. Surfaces: main window, nudge pop-up, quick-add bar.
Audience/job: one senior accountant; see what is late and due today, answer reminders, add tasks in seconds.
Constraints: Fluent UI v9 components only; frameless always-on-top pop-up; keyboard first.

## Direction contract
seed: none (pinned) — user pinned Fluent UI v9 / Windows 11 look.
THESIS: The list comes to him. Refuses the passive checklist that waits to be opened: lateness is the loudest thing on screen, and every reminder ends in a decision.
OWN-WORLD: Fluent web light theme (dark follows Windows), Segoe UI, Outlook-blue brand accent only on primary actions and selection; Fluent danger red only for lateness. Neutral surface, a second neutral for the nav rail. Circular checkboxes like To Do.
STORY: He sees how many are late, ticks off or snoozes, adds new ones with one line of plain words.
FIRST VIEWPORT: Main: nav rail left (Today with count, Upcoming, Inbox, Done, Settings), Today heading with date and "2 overdue · 3 due today", add box right under it, then Overdue rows, Due today rows. Pop-up: heading, overdue list first, footer with Snooze all and Open Nudge.
MEMORABLE MOMENT: the pop-up that waits for an answer; closing it only snoozes.
UNRESOLVED: none.
