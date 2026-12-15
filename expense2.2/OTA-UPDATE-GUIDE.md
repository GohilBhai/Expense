# Update ExpenseFlow without reinstalling

You install one APK. After that, most changes reach your phone over the internet.

**Status:** the project is configured, but no update has ever been delivered to a phone. That needs your Expo account and a real build. Step 9 shows how to prove it works.

## What you need once
- A computer with [Node.js 22 LTS](https://nodejs.org), [Git](https://git-scm.com/downloads) and VS Code
- A free account at [expo.dev](https://expo.dev/signup)
- Android Studio is **not** needed; Expo builds the APK on its servers

Free accounts have monthly limits on builds and updates: see [expo.dev/pricing](https://expo.dev/pricing).

## 1. Open the project
Unzip it, open the `expenseflow` folder in VS Code, then **Terminal → New Terminal**:

    npm install
    npm install --global eas-cli

## 2. Log in to Expo

    eas login
    eas whoami

## 3. Connect the project to your account (once)

    git init
    eas init
    eas update:configure

If Git asks who you are, run `git config --global user.name "Your Name"` and `git config --global user.email "you@example.com"`, then repeat.

- `eas init` creates the project and writes its **project ID** into `app.json`.
- `eas update:configure` writes your **update address** (`updates.url`) into `app.json`.

Check that `app.json` now contains both `"projectId"` and `"url": "https://u.expo.dev/..."`, and still has `"runtimeVersion": { "policy": "fingerprint" }`. Then save this state:

    git add .
    git commit -m "Connect to Expo"

**Do this before building.** An APK built without the update address can never receive updates.

## 4. Back up data already on your phone
If ExpenseFlow is already installed (for example from a GitHub build), open it: **Account → Export, backup and restore → Create JSON backup**, and save the file somewhere outside the app, such as Google Drive.

The new APK is signed with a different key, so Android will not install it over the old one. **Uninstalling deletes the app's data**, so make the backup first and check the file exists. Your PIN is not in the backup; set it again.

## 5. Build the APK

    eas build --platform android --profile preview

Answer **Yes** if asked to generate a new Android Keystore. Expo stores it and reuses it for later builds. The build can take a while, especially in the free queue.

## 6. Install it
1. When the build finishes, open the link (or scan the QR code) on your phone.
2. Download the APK and tap it.
3. Allow **Install unknown apps** if asked, then **Install**.
4. Restore your backup: **Account → Export, backup and restore → Restore from backup**.
5. Open **Account → About**. It should say `Running the version built into the APK · channel preview`.

## 7. Publish an update
Change your code, check it, then publish:

    npm run typecheck
    npm test
    eas update --channel preview --platform android --environment preview --message "Describe the change"

(`npm run update:preview -- --message "Describe the change"` does the same as the last line.)

## 8. Check that it was published

    eas update:list --branch preview
    eas channel:view preview

You can also see it on expo.dev under your project → **Updates**.

## 9. How your phone receives it
1. Connect to the internet and open the app. It downloads the update in the background.
2. **Close it fully** (swipe it away from recent apps).
3. Open it again. The new version is now running.
4. If not, repeat once more.

**Account → About** then shows `Running update xxxxxxxx`. The app never restarts itself while you are using it, and an update does not touch your saved data. If you are offline or Expo is unreachable, it simply keeps the current version.

**First test:** change a small piece of text, publish it, and confirm it appears. Only then rely on updates.

## 10. When you need a new APK
Updates carry JavaScript, TypeScript, and images or fonts used by that code. Build and install a new APK (steps 5 and 6) if you:

- add, remove or upgrade a library that contains native code (most `expo-*` and `react-native-*` packages)
- upgrade the Expo SDK or React Native
- change native settings in `app.json`: permissions, plugins, package name, app name, app icon or splash screen
- change `eas.json` build settings that affect the app

A new APK from the same Expo account installs **over** the old one and keeps your data. Still back up first.

The app enforces this with a "fingerprint" of its native parts: an update is only offered to an APK with the same fingerprint. So an incompatible update is **not delivered** rather than crashing the app.

## If an update does not arrive
1. Check **About** says `channel preview`.
2. Find your build ID with `eas build:list`, then run:

       eas fingerprint:compare --build-id YOUR_BUILD_ID --environment preview

   If it reports differences, something native changed: build a new APK.
3. Make sure you published with `--channel preview` and `--platform android`.
4. Close and reopen the app twice.

## Undo a bad update

    eas update:rollback

Follow the prompts. Then close and reopen the app twice.

## Important rules
- In `src/db/schema.ts`, **never edit a migration that has already shipped**; add a new one at the end. A database change delivered by an update cannot be undone by rolling back, so back up first.
- Never put passwords or secret keys in the code: anything in an update can be read by whoever downloads it.
- APKs built by the GitHub workflow in `.github/` do **not** receive these updates. Use `eas build`.
- The `production` profile makes a Play Store bundle (AAB) on a separate `production` channel. Raise `android.versionCode` for each store upload.
