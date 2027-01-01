# Fit for Android

## Install

1. On Android 8 or later, open the [latest release](https://github.com/lakshaysangwan/fit/releases/latest) and download the Fit APK under Assets.
2. Open the APK. If Android asks, allow this browser to install apps, then turn that permission off again after installation.
3. Open Fit while online and sign in. Use the same email as on the website. Wait for the first sync to finish before going offline.

Keep Chrome or another compatible browser up to date. Fit uses a [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity/overview) to open the production website. Some browsers show a toolbar. The browser stores local workouts for this site. Let pending changes sync before you clear site data or switch browsers.

Website releases update the interface. For a launcher update, install the newer APK over the old one.

## Build

Use Android Studio with JDK 21, SDK Platform 36.1 and Build Tools 36.1.0. From this folder on Windows, run the following commands with JAVA_HOME and ANDROID_HOME set.

```powershell
.\gradlew.bat assembleDebug assembleRelease lintRelease
```

The debug package uses a separate app ID and can show a browser toolbar. Both builds connect to production. The release build is unsigned.

## Publish an update

1. Increase versionCode and versionName in build.gradle. Build again and run `./sign.ps1` in Windows PowerShell under the original signing account.
2. Compare the published [website association](https://fit.lakshaysangwan.dev/.well-known/assetlinks.json) with the public fingerprint printed by the script. The script also checks the copy in this repository.
3. Test the signed APK on Android, including login, an offline workout, reopening the app, and sync after reconnecting.
4. Tag the reviewed commit and attach the signed versioned APK and its .sha256 file from build/outputs/apk/release to a GitHub release. Keep the unsigned package and all signing files private.

The original key lives outside Git in `%LOCALAPPDATA%\Fit\secrets.local`. The password file is encrypted for the current Windows user. Back up the PKCS12 file and store its password separately in a password manager. Copying the encrypted password file alone to another PC is insufficient. Updates require the original signing key.

For a separate fork, use a new package name and your own domain. Replace the website addresses in the manifest and resources. Remove the inherited website association before using `./sign.ps1 -CreateKey` once. Publish your own package name and signing fingerprint using [Digital Asset Links](https://developer.android.com/training/app-links/configure-assetlinks).
