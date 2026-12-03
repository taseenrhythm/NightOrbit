# NightOrbit · Android Pomodoro

**Focus among the stars.** Version 1.0.0 — an Android-first, local-first study companion with a deep star-night color palette. No account, paywall, advertising, analytics service, or API key.

> This archive contains Android project source, **not a prebuilt APK**. It uses a native Java Activity with a bundled HTML/CSS/JavaScript WebView interface, native Android alarm notifications, file pickers and MediaPlayer. It does not require a website, server, or internet connection for its offline functions.

## What is included

| Module | Features |
|---|---|
| Focus timer | Focus, short break and long break; start, pause, resume, reset, skip; customizable durations and cycle length; optional auto-start while visible; Zen view; optional screen awake |
| Local storage | Timer end time and session state survive normal reopening; device-local tasks, audio link library, profile, clock art, settings, logs and usage records |
| Tasks | Create, check off, edit, add category and notes, delete; assign a task to a focus session and count completed sessions |
| Insights | Daily goal, completed sessions, today/all-time focus minutes, daily streak, foreground app time, 7-day graph, 28-day activity calendar, recent history, CSV export |
| Ranks | Stargazer → Moonwalker → Navigator → Pathfinder → Constellation → Aurora → Cosmic Sage |
| Sounds | Three original loopable offline soundscapes, device audio selection, volume controls; saved SoundCloud and YouTube share URLs; launch SoundCloud and Brave respectively when installed |
| Clock studio | Orbit, analog countdown, minimal, and custom artwork with countdown overlay; six deep-night palettes and two arbitrary color pickers |
| Profile | Editable display name, motto and photo stored locally |
| Android alerts | AlarmManager completion alerts, optional exact scheduling, notification sound/vibration; reschedule pending timer after reboot |
| Data | JSON backup export/restore, session CSV, confirmed reset |

### Rank design

Each of the first three completed focus sessions per local calendar day awards 10 XP (30 XP maximum each day). Sessions beyond that still count in the history but do not increase rank XP. Rewards encourage consistent, balanced practice rather than endless sessions. The daily goal is independent of rank rewards. There is no automatic session chaining by default.

## Option A: Build with GitHub Actions (easiest if you've already used GitHub)

1. Extract NightOrbit-Android.zip. The project folder is **NightOrbit**.
2. Create a new empty GitHub repository (a private repo is fine). Upload or push **the contents of NightOrbit**, not the parent folder. The repository root must contain `settings.gradle`, `build.gradle`, `app/`, `tests/` and the hidden `.github/workflows/android.yml`.
3. For reliable handling of hidden files, use Git at the project root:
   ```bash
   git init
   git add .
   git commit -m "Initial NightOrbit Android project"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
   git push -u origin main
   ```
   Replace the placeholders with your own repo; no API credential is embedded.
4. Open **Actions → Build Android APK**, and choose **Run workflow** if it did not trigger after pushing to main.
5. Wait for the workflow to finish successfully. In the run's **Artifacts** section download **NightOrbit-debug**. Extract the downloaded artifact to get `app-debug.apk`.
6. Transfer that APK to your Android phone. Open it using your Files app and allow installation from that particular trusted source if prompted. This is a debug-signed, personal-testing build, not a Play Store release. Check the workflow result before installing.
7. From NightOrbit's Settings → Android alerts, enable notifications and precise timer alarms on devices that require permission. Run a short focus session and validate alerts while the app is backgrounded.

GitHub builds require Actions access and network access to obtain the Android build tools and dependencies.

## Option B: Build locally with Android Studio

Use Android Studio compatible with Android Gradle Plugin 8.7, JDK 17, **Gradle 8.9**, Android SDK Platform 35, and Build Tools 35.0.0. The project uses AGP 8.7.3 and Java 17. No third-party runtime libraries are required.

1. Install Android Studio: https://developer.android.com/studio
2. In SDK Manager, install Platform 35 (Android 15), Build Tools 35.0.0 and platform-tools.
3. Install Gradle 8.9 from https://gradle.org/releases/ if your IDE does not offer automatic Gradle setup. Set the IDE Gradle JVM to JDK 17.
4. Open the extracted `NightOrbit` folder (the one containing `settings.gradle`). Select the installed Gradle 8.9 distribution in the IDE's Gradle settings if needed. The official Gradle wrapper binary is not bundled.
5. Let Gradle sync. Connect an Android device or create an emulator and Run the app.
6. For a debug installable file, use Build → Generate App Bundles or APKs → Generate APKs (the exact menu name may vary), or run:
   ```bash
   gradle :app:assembleDebug
   ```
   Output: `app/build/outputs/apk/debug/app-debug.apk`.
7. Optionally run `gradle wrapper --gradle-version 8.9` from this folder to generate an official Gradle wrapper for future builds, then use `./gradlew :app:assembleDebug` on Unix or `gradlew.bat :app:assembleDebug` on Windows.

Minimum SDK 26 (Android 8), target SDK 35 (Android 15). A reasonably current Android System WebView is needed.

## Preview and source layout

The interface is real app code. To test the same interface without Android-specific services, open a terminal from the project folder:
```bash
python -m http.server 8080 --directory app/src/main/assets
```
Visit http://localhost:8080 in Chrome. The optional standalone NightOrbit-Preview.html also embeds the UI and built-in audio for offline browser exploration. Browser-preview data is separate from APK data, and browser playback and alerts are not Android-native.

```
NightOrbit/
├── .github/workflows/android.yml       # Debug APK build workflow
├── app/build.gradle
├── app/src/main/AndroidManifest.xml
├── app/src/main/java/com/nightorbit/focus/
│   ├── MainActivity.java                # Native WebView, audio, file, link bridge
│   ├── TimerAlarm.java                   # Alert scheduling and notification
│   └── BootReceiver.java                 # Restart pending alarm after reboot
├── app/src/main/assets/
│   ├── index.html                       # All screens and dialogs
│   ├── style.css                        # Galaxy-night visual system
│   ├── app.js                           # Interaction and local persistence
│   ├── engine.js                        # Timer, stats and reward logic
│   └── audio/                           # Original generated WAV loops
├── app/src/main/res/                    # App icon, notification icon, theme
└── tests/                               # Engine tests, UI smoke test, audio generator
```

## Important limitations

- SoundCloud and YouTube integration means **saved track/playlist links and external launching**, not a built-in streaming client. The Android app tries to open SoundCloud in the official app and YouTube in Brave; it falls back to the system's handler. It does not extract audio from YouTube, block ads, bypass subscriptions, or promise background streaming. Internet access and provider/browser rules apply outside NightOrbit.
- Custom clock integration means importing your own image or clock face artwork. NightOrbit overlays its live countdown. It does not execute arbitrary user-supplied clock programs.
- Audio imported through Android's document picker is a retained content URI. The file remains in its original location; if moved or deleted it may need to be selected again. Backups contain the music links and settings, not the imported audio file.
- Focus and break timers use a saved end timestamp, so they catch up after backgrounding or reopening. Manually changing the device time may affect a running timer. A completed focus session is recorded when the interface next becomes active. Auto-start is allowed only while visible, preventing an unattended chain.
- Android may delay completion alerts without exact-alarm permission or under some battery restrictions. Force-stopping the app can cancel alarms until the app is opened again. The notification channel follows Android user settings. Imported local audio may stop if Android kills the app process.
- No account or cloud synchronization. Data remains in this app's local WebView storage. Android uninstall or Clear storage removes it. Export backups for portability; restoring a backup replaces existing local records and resets the active countdown.
- This is a functional v1 source project. The timer engine was tested; the native APK could not be compiled or installed in the authoring environment because the Android SDK/Gradle were unavailable and SDK download access was restricted. The browser UI smoke test is provided, but could not run there because the Chromium executable was missing. Test both on a real Android device before sharing an APK publicly.

## Tests

```bash
node --test tests/engine.test.cjs
```
The 7 tests cover defaults, elapsed timing/pause-resume, reopening/duplicate completion, long-break cycles, XP cap and streak, provider link validation, and persisted settings validation.

Optional full browser smoke test:
```bash
python -m pip install playwright
python -m playwright install chromium
python tests/ui_test.py
```

Official Android references:
- https://developer.android.com/build/releases/agp-8-7-0-release-notes
- https://developer.android.com/develop/background-work/services/alarms
- https://developer.android.com/about/versions/14/changes/schedule-exact-alarms

Original loop assets can be reproduced using `python tests/generate_audio.py` (requires NumPy). No commercial song recordings are bundled.
