# Fit

A workout log for weights and cardio. Use [Fit on the web](https://fit.lakshaysangwan.dev) or download the [Android APK](https://github.com/lakshaysangwan/fit/releases/latest). On iPhone, add the site to your home screen from Safari.

Sign in online the first time. After that, log workouts offline and sync when you reconnect. Android and the website use the same account. See [Android installation and builds](android/README.md).

<p>
  <img src="docs/images/today.png" width="24%" alt="Today shows exercises, sets and last time's weights" />
  <img src="docs/images/workout.png" width="24%" alt="Logging sets, with a new record shown in gold" />
  <img src="docs/images/week.png" width="24%" alt="Scheduling workouts across the week and reviewing missed sessions" />
  <img src="docs/images/running.png" width="24%" alt="Running totals with a chart of distance" />
</p>

## Features

- **Fast logging:** every set starts with last time's numbers, so repeating one takes a single tap.
- **Plates:** tap the plates on the bar to get the weight, or just count them when the numbers have worn off. You choose the plate sizes.
- **Runs:** log distance and time, or parts at different speeds for treadmill intervals.
- **Weekly plan:** the Week tab lets you schedule sessions, move missed sessions and choose whether changes apply this week or every week.
- **Progress:** totals by week, month or year, with records and a chart for each exercise.
- **Rest timer:** counts down after each set. The Android app also rings when the phone is locked.
- **No account needed in the Android app:** guests keep their workouts on the phone only, and can move them into an account later.
- **Offline first:** everything is saved on the device and syncs between devices later.
- **Your data:** back it up to a file and restore it, download it as CSV, or delete the account and everything in it.

It works on phones, tablets and computers, in light and dark mode. Navigation uses tabs on phones and a rail on wider screens.

## Built with

React, TypeScript, Material UI and Dexie in the browser. Hono, Drizzle and D1 on Cloudflare Workers. The Android app packages the same screens with Capacitor. Tested with Vitest and Playwright.

## Run it

Needs Node 24 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Open http://localhost:5173 and create an account. No email is sent locally: the confirmation link appears in the terminal.

## Test it

| Command | Covers |
|---|---|
| `npm run typecheck` and `npm run lint` | Types and code style |
| `npm run test:unit` | Training, plate and plan logic, totals, offline sync |
| `npm run test:workers` | The API, against a local database |
| `npm run test:e2e` | Full journeys at phone and desktop sizes. Run `npx playwright install` first. |

## Deploy it

Set your own domain in [wrangler.jsonc](wrangler.jsonc): `routes`, `APP_ORIGIN` and `EMAIL_FROM`. Then:

```sh
npx wrangler login
npx wrangler d1 create fit                       # replace the id in wrangler.jsonc with the printed one
npx wrangler d1 migrations apply fit --remote
npm run build && npx wrangler deploy
npx wrangler secret put RESEND_API_KEY           # a Resend key for your domain
```

Sign-up stays closed until the email key is set. To make the app invite-only, also set a `SIGNUP_CODE` secret.

### Release

`npm run release` checks everything a release needs: a clean `main`, versions, all tests, the website build and the signed APK. It publishes nothing until you add `--publish`.

```sh
npm run release -- --web-only --publish                  # the website
npm run release -- --android-only --notes notes.md --publish   # the Android app
npm run release -- --notes notes.md --publish            # both, the app first
```

It stops at the first problem and says what was done. Running it again after a fix is safe. Building and signing the app needs Windows, see [Android installation and builds](android/README.md).

Installed Android apps keep using the version they have, so changes to the API must keep working with older ones.

It fits the free plans of Cloudflare and Resend. Limits on sign-up, sign-in and emails are in [wrangler.jsonc](wrangler.jsonc) and [worker/lib/limits.ts](worker/lib/limits.ts).

## Where things are

| Folder | What it holds |
|---|---|
| `src/` | The app. Screens read only from the database on the device. |
| `worker/` | The API: accounts and sync |
| `welcome.html`, `privacy.html`, `delete-account.html` | The public pages, with their parts in `src/site/`. Names and the contact address are in `shared/app.ts`. |
| `shared/` | Data rules used by both |
| `android/` | The Android app around the screens |
| `docs/` | [What it does and why](docs/PRD.md) |

## Credits

The exercise list comes from [free-exercise-db](https://github.com/yuhonas/free-exercise-db), which is in the public domain.

## Licence

Copyright (C) 2027 Lakshay Sangwan

Fit is free software under the [GNU Affero General Public License](LICENSE), version 3 or later. You may use, change and share it. If you share a changed version, or let people use one over a network, you must offer them its source code under the same licence.
