# Fit: product requirements

Version 1 · 2 January 2027

## Problem

Training notes end up scattered or never written down, so it is hard to know what to lift today and whether anything is improving. Existing apps work, but the data lives on someone else's service and mixed training (weights and cardio) is often an afterthought.

**The main risk is not a missing feature. It is that logging feels like work and stops after two weeks.** Every decision below favours fast logging over more features.

## Who it is for

One person who trains with weights and does cardio, on an Android phone or an iPhone, and sometimes looks at progress on a laptop. Others can have their own separate accounts.

## What version 1 does

| As a person training, I want to | So that | Done when |
|---|---|---|
| log a set with last time's numbers already filled in | I am not typing between sets | A repeat set takes 1 tap. A changed weight takes 2. |
| see today's workout clearly | I can log it without hunting for exercises | Today shows the full exercise table with grouped sets and previous numbers, and keeps other routines in a secondary disclosure. |
| have a week of my own, from a template or built by me | I know what is due today | The Week tab offers ready-made weeks or seven empty days until there is a plan, then shows the schedule. Today shows the planned session with last time's numbers. |
| keep my routines in one place | I can change them without looking through the week | A page of its own lists every routine with its exercises, to make, edit and delete. Week and Today lead there. A routine always shows a list mark and how many exercises it has. |
| fill my days without mix-ups | the week stays clear | Routines are added day by day, with own and ready-made ones in separate boxes. A routine goes on a day once, and a tap on one that is there says why. **Clear my week** asks first and can be undone. |
| fit in sessions I did not get to | two days off do not ruin the week | The Week tab shows missed sessions and lets me move, skip or place them by hand, for this week only or every week. Days that were over before a plan arrived, also from a backup, never count as missed. |
| start with an empty workout | I can decide as I go | It offers an exercise or a whole routine, also later on. A routine added to an empty workout makes it that routine, so the week ticks it off. Added later, only its exercises come in, and none twice. |
| log a weight by its plates | worn-off numbers do not stop me | Tapping the plates on the bar gives the weight. When even the plates are unreadable, only their number is logged. Plate sizes can be added or switched off. |
| log runs whole or in parts | changing the treadmill speed is not a problem | A whole run takes distance, time and an optional top speed. Parts take a speed and a time, and add up to one run. A switch says outdoor or treadmill until the first part is logged, and starts where the last run was. |
| log holds and bodyweight work properly | mixed training fits in one place | Each exercise asks only for what it needs. Pull-ups and the like can have added weight. |
| use it with no signal | a basement gym does not matter | Sets are saved on the device at once and upload later, with nothing lost or duplicated. |
| see totals for a period | I know how much I trained and ran | Totals by week, month, year and all time, for everything, for all running together and for each exercise, compared with the period before. |
| see whether I am improving | I stay motivated | Each exercise has records and a chart. A new record is announced as it happens. |
| fix mistakes easily | I trust the log | Anything logged can be edited, including its date. A forgotten workout can be added later. Anything removed can be undone. Cancelling a workout that has exercises asks first. |
| keep it private | it is my health data | Accounts need a confirmed email. Nobody can see anyone else's data. An account can be deleted completely. |
| take my data out | I am never locked in | One button downloads a CSV. |
| keep a copy of everything and put it back | a lost phone or a wrong tap costs me nothing | One file holds all records. Restoring shows what is new first, adds only that, and never changes what is there. |

Made for phones, tablets and computers, in light and dark mode. Navigation uses tabs on phones and a rail on wider screens.

## Not in version 1

**Next** — Allow a guest to log workouts on this device before signing in. Make the risk of clearing local storage clear and offer export and a choice to transfer workouts into an account.

**Left out on purpose:** warm-up sets and effort ratings, because they add taps to every set. Nutrition, AI coaching, watches and heart rate, GPS tracking, social features, photos and video, supersets, and reminders. Each is a separate decision after the check below.

Runs are typed in, not tracked by GPS: a web app cannot follow a phone that is locked.

## How we will know it works

At least 90% of workouts logged over the first 4 weeks. If not, fix logging speed before adding anything.

## Decisions

| Decision | Why |
|---|---|
| Installable web app, and the same screens packaged for Android | One codebase covers Android, iPhone and desktop. The Android app adds what a page cannot do, such as ringing while the phone is locked, and uses the same backend. |
| The Android app works without an account, the website does not | A browser may clear its data at any time. In the app it stays until the app is uninstalled, and guests are told so before they start. |
| Links to the website open the Android app, and the website never switches to it by itself | An emailed link belongs where the person is waiting for it. In the browser, **Open in app** leaves the choice to them. |
| A backup is a plain JSON file with the records as they sync | Older files stay readable by their format number, and the app and the website read the same ones. It is not encrypted: a forgotten password would make it useless. |
| The start page depends on the session cookie | Someone signed out sees what Fit is, and someone signed in goes straight to Today. The server decides, so neither page shows first by mistake. Only the public pages may be found by search engines. |
| Android updates are downloaded from GitHub by hand | The app says when there is a newer version. Installing it by itself would need a permission that is too wide for a workout log. |
| React, Hono, Drizzle and D1 on Cloudflare | One small stack for the whole app, and it fits the free plan. |
| The device holds a full copy and the server syncs it | Screens are instant and work offline. |
| Anyone can sign up, with an emailed link to confirm the address | Friends can join without asking. An invite code can be switched on later without new code. |
| Strict limits on sign-up, sign-in and emails, and no bot check | Keeps the app safe and inside the free plans while only a few people use it. |
| Weeks start on Monday, and changes touch only the current week unless "Every week" is chosen | A missed day never changes the plan itself. |

## Known limits

- **Two devices editing the same workout at once:** the newest change wins for the whole workout.
- **Rest timer on the website:** it cannot ring while the phone is locked. Web apps cannot schedule local alerts. The Android app can.
- **Sign-in on Cloudflare's free plan:** checking a password takes about 15 ms of processor time, measured on another app with the same check, against a 10 ms limit that Cloudflare enforces loosely. Fine for a few people. If sign-in ever fails with error 1102, the fix is the $5 a month plan, with no code change.
