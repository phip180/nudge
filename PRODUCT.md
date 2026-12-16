# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Electron desktop app for Windows 10/11; screens are web tech, but it must behave like a native Windows app.)

## Stack

Electron 45 + React 19 + Fluent UI v9 (user's choice of component library), Vite build, electron-builder NSIS per-user installer. Chosen with the user on 2026-12-16.

## Users

One person: a senior accountant at executive level, on his office Windows PC. He has a lot on his table, tasks arrive from many places (mostly email), and he forgets things. He is not technical and does not ask for things directly.

## Product Purpose

One list of everything he has to do, which comes to him instead of waiting to be opened: a pop-up when he logs in or unlocks the computer, repeat pop-ups while things are overdue, and emails through his own Outlook. Success: nothing slips, and he trusts the list enough to put everything into it.

## Positioning

Ordinary to-do apps remind once and then wait. Nudge keeps asking until each task is done or deliberately moved, and it does so on his own machine with his own Outlook; no cloud account.

## Operating Context

Corporate Windows PC, Microsoft Outlook (classic, to be confirmed), office hours, meetings and presentations. He locks the screen more than he shuts down. Works around accounting deadlines: monthly and yearly returns, payroll, audits, client calls.

## Capabilities and Constraints

- No admin rights; per-user install; starts at login.
- Data stays local (JSON in his profile). Email only through Outlook.
- Pop-ups must be hard to ignore but never trap him and never interrupt a presentation.
- Phone access is a later phase, not now.

## Brand Commitments

Name: Nudge. Look: Microsoft Fluent (Fluent UI v9), so it sits naturally beside Outlook and Windows 11. Voice: plain, calm, respectful of a senior person; never cute, never scolding.

## Evidence on Hand

None. No real task data; screenshots use made-up demo tasks, labelled as such.

## Product Principles

1. Getting a task in takes under five seconds.
2. Today first: what is late and what is due today always leads.
3. Every way out of a reminder is a decision (done, snooze, reschedule); ignoring it brings it back.
4. Firm, not hostile: never steal a presentation, never shame.
5. Everything in one place.

## Accessibility & Inclusion

Keyboard operable throughout (he may live on the keyboard); readable at Windows' default scaling and at 125–150%.
