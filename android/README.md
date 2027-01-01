# Fit for Android

## Install

1. On Android 8 or later, open the [latest release](https://github.com/lakshaysangwan/fit/releases/latest) and download the Fit APK under Assets.
2. Open the APK. If Android asks, allow this browser to install apps, then turn that permission off again after installation.
3. Open Fit while online and sign in. Use the same email as on the website. Wait for the first sync to finish before going offline.

You can also choose **Continue without an account**. Those workouts stay only on this phone, and uninstalling Fit or clearing its data deletes them for good. Create an account later to keep them.

**Coming from 2.0.0:** sign in once more, and your synced workouts come back. Workouts logged in 2.0.0 without an account do not carry over.

**Coming from version 1:** open the old app once while online and let it sync. Then install the new one over it and sign in again. Version 1 kept its data in the browser, and the new app keeps its own.

Allow notifications when Fit asks at your first rest. The phone then rings when a rest is over, also when it is locked. Without them, the rest timer still works while Fit is on screen.

Links to the website, such as the ones in Fit's emails, open in the app. If they open in the browser instead, turn on **Open supported links** in the phone's settings for Fit.

Fit looks for a newer version on GitHub when you open it, at most once an hour, and tells you when there is one. You can also check in Settings. Installing it is up to you: open the new APK and it goes over the old one, with your data kept.

## How it works

The app holds the website's screens, packaged with [Capacitor](https://capacitorjs.com/docs/android). They come from the same code in `src/`, and talk to the same server. What the phone does differently is in two files: [native.android.ts](../src/lib/native.android.ts) and [update.android.ts](../src/lib/update.android.ts).

The screens come from the app but are shown under the website's address. With the [website association](../public/.well-known/assetlinks.json), that lets a password manager offer the login saved for the website. Android keeps the app's data by address, so changing `server.hostname` in `capacitor.config.ts` would leave everyone's data behind.

The same association lets links open the app. Which pages do is listed twice, in the [manifest](app/src/main/AndroidManifest.xml) for Android and in [links.ts](../src/lib/links.ts) for the app, and a test compares them. Everything else on the site, such as `/api`, stays with the browser. In Chrome, the website offers **Open in app** when version 2.1.0 or later is installed.

Requests leave from Android rather than from the page, so the server needs no exception for the app and the session cookie stays out of reach of the page's code.

**Changes to the server must keep working with older versions of the app.** The website is always new, but an installed app stays as it is until someone updates it. Add fields and addresses, and keep the old ones until nobody uses a version that needs them.

## Build

Needs JDK 21 and an Android SDK. On Windows, set `JAVA_HOME` and `ANDROID_HOME`, then run from the project folder:

```powershell
npm run build:android
cd android
.\gradlew.bat assembleRelease lintRelease
```

The release build is unsigned and always uses the live server.

To try the app against a local server, build the debug app. It has an ID of its own, so it installs beside the real one.

```powershell
$env:FIT_API_ORIGIN = "http://127.0.0.1:4331"   # must be the server's APP_ORIGIN
npm run build:android                            # once, for the plugins
npm run build:android:debug
adb reverse tcp:4331 tcp:4331
cd android; .\gradlew.bat installDebug
```

Without `build:android:debug`, the debug app uses the live server. Set `FIT_RELEASE_URL` as well to try the update notice with an answer of your own.

## Publish an update

1. Raise `versionName` and `versionCode` in [app/build.gradle](app/build.gradle), commit and push.
2. Write the release notes in a file outside the project.
3. Rehearse, which checks everything and publishes nothing: `npm run release -- --android-only --notes notes.md`
4. Install the signed APK from `app/build/outputs/apk/release` on a phone over the old version. Try signing in, a workout without a connection, and the sync after it.
5. Release it: `npm run release -- --android-only --notes notes.md --publish`

Every release carries the same signed APK twice, as `Fit-<version>.apk` and as `Fit.apk`. The website links to [the second](https://github.com/lakshaysangwan/fit/releases/latest/download/Fit.apk), because its name never changes.

Leave out `--android-only` to release the website too. The app goes first, because the website links to its download. If the new app needs something new from the server, release that on its own before, with `--web-only`. Version 2.0.0 needs nothing new. After a failure, fix the problem and run the same command again: finished steps are recognised, and a release that is out is never changed.

## Signing

`sign.ps1` signs the release build and checks it against the [website association](../public/.well-known/assetlinks.json). The release command runs it for you, in the Windows account that made the key.

The original key lives outside Git in `%LOCALAPPDATA%\Fit\secrets.local`. The password file is encrypted for the current Windows user. Back up the PKCS12 file and store its password separately in a password manager. Copying the encrypted password file alone to another PC is insufficient. Updates require the original signing key.

For a separate fork, use a new package name in `app/build.gradle` and `capacitor.config.ts`, and your own addresses in the manifest, `strings.xml`, `vite.config.ts`, `vite.android.config.ts`, `src/lib/links.ts`, `src/lib/installedApp.ts`, `src/components/GetApp.tsx`, `src/lib/release.ts` and `scripts/release.ts`. Remove the inherited website association before using `./sign.ps1 -CreateKey` once. Publish your own package name and signing fingerprint using [Digital Asset Links](https://developer.android.com/training/app-links/configure-assetlinks).

The app uses `USE_EXACT_ALARM` for the rest timer. Google Play allows that only for alarm, timer and calendar apps, so check its policy before publishing there.
