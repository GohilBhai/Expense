# ExpenseFlow 2.6

**New in 2.7:**
- Calendar days in Add expense always stay on one line per week (7 columns).
- Statistic: "Last 6 months" is now a table (Income / Spent / Saved, spending bars, totals).
- Account switcher: pick "All accounts" or one account; Home, History, Budgets, Statistic, Family and Reports then show only that account.
- Recurring: full screen to add, edit, pause, resume, skip, delete, with an optional end date and upcoming dates (database migration 3, additive).
- History has a Table view: month blocks with subtotals and a grand total.

**New in 2.6:**
- **Custom category icons:** pick from 64 built-in icons or any emoji (Account > Categories > tap a category > Icon).
- **Cleaner PDF** with numbered sections, "Prepared for" showing your name exactly as saved in Account, and a summary at the top.
- **Month-wise PDF:** Statistic > Export > *Months* (tap any months, or Last 3/6/12) or *Range* > month-wise. One PDF, one section per month, every record included (up to 36 months).
- **Smaller APK:** release builds use R8 code shrinking, resource shrinking, compressed JS bundle and compressed native libraries, and build only for 32-bit and 64-bit ARM phones (nearly all Android phones). Emulators on a PC (x86) are not included; for those, remove `buildArchs` in app.json.

**New in 2.5:** two new looks. Light theme is *Clay Pop* (soft cream and lilac, plump raised cards). Dark theme is *Obsidian Gold* (near-black with champagne metal). Tap the sun/moon button on Home to switch, or choose Light, Dark or System under Account > Theme. No data, features or logic changed.

Offline expense tracker and budget manager for Android (React Native, Expo SDK 57, TypeScript).

## Recommended: see OTA-UPDATE-GUIDE.md

## Alternative: get an APK (no updates) without installing anything (GitHub builds it)
1. Create a free account at github.com and make a new **private** repository.
2. Unzip this project. On the repository page choose **uploading an existing file** and drag in everything *inside* the `expenseflow` folder, then **Commit changes**.
3. Check that `.github/workflows/build-apk.yml` appears in the repository. Folders starting with a dot are often hidden and skipped. If it is missing: **Add file → Create new file**, type that exact path as the name, paste the file's contents, commit.
4. Open the **Actions** tab, wait for "Build Android APK" (roughly 15–30 minutes).
5. Open the finished run, download **ExpenseFlow-apk**, unzip it.
6. Copy `app-release.apk` to your phone, open it, and allow "Install unknown apps".

This APK is signed with the Expo template's public debug key: fine for your own phone, not for the Play Store.

## Build on your own computer
Needs Node 22, JDK 17, Android Studio (SDK and `ANDROID_HOME` set).

    npm ci                                  # install dependencies
    npm run typecheck && npm test           # checks
    npm start                               # development server
    npm run android                         # run on device/emulator (see note)
    npx expo prebuild --platform android    # generate android/
    cd android
    ./gradlew assembleDebug                 # debug APK
    ./gradlew assembleRelease               # app/build/outputs/apk/release/app-release.apk
    adb install -r app/build/outputs/apk/release/app-release.apk

For over-the-air updates, see [OTA-UPDATE-GUIDE.md](OTA-UPDATE-GUIDE.md). APKs built the GitHub way below do not receive them.

## Play Store bundle (AAB)
Create your own key once and keep it out of source control:

    keytool -genkeypair -v -keystore ~/expenseflow.jks -alias expenseflow -keyalg RSA -keysize 2048 -validity 10000
    cd android && ./gradlew bundleRelease \
      -Pandroid.injected.signing.store.file=$HOME/expenseflow.jks \
      -Pandroid.injected.signing.store.password=YOUR_PASSWORD \
      -Pandroid.injected.signing.key.alias=expenseflow \
      -Pandroid.injected.signing.key.password=YOUR_PASSWORD

Output: `app/build/outputs/bundle/release/app-release.aab`. Raise `versionCode` in `app.json` for every upload.

## Architecture
`src/domain` pure logic (money, dates, recurrence, totals, filters) · `src/db` schema, migrations, repository · `src/services` backup, security, files, notifications · `src/state` Zustand store · `src/components`, `src/screens`, `src/theme` UI.

Libraries: React Navigation, expo-sqlite, Zustand, Zod, react-native-svg, expo-secure-store, expo-local-authentication, expo-notifications. Versions are locked in `package-lock.json`.

## Database
Tables: members, transactions, accounts, categories, budgets, recurring, settings, notifications. Money is integer paise/cents. Dates are local `YYYY-MM-DD`. Foreign keys, checks, indexes, versioned migrations (`PRAGMA user_version`), and a unique index that stops duplicate recurring entries. Categories and accounts are archived, not deleted.

## Features
Calendar and time picker, calendar view of transactions, undo after delete, Onboarding, dashboard, expense/income/transfer add, edit, delete, duplicate, search, filters and sort, categories, accounts, monthly/weekly/custom and category budgets with 50/75/90/100% alerts, recurring entries, week/month/year reports, CSV, PDF, JSON backup and restore, light/dark/system theme, INR/USD/EUR/GBP/AED, PIN and biometric lock.

## Security and privacy
- Parameterised SQL; imports are schema-validated and applied atomically.
- PIN stored as a salted, iterated SHA-256 hash in Keystore-backed SecureStore, with increasing delays after 5 failures. Re-locks after 30 seconds in the background.
- Internet access is used only for Expo over-the-air updates; financial data is never sent. Android auto-backup is off; no analytics or ads.
- The database and exported files are **not encrypted**. They rely on Android's app sandbox, so a rooted or compromised phone could read them.

## Testing
36 Jest tests: domain logic, repository/backup/persistence against real SQLite (Node's engine, not expo-sqlite), and one full-app journey with native modules mocked. `.maestro/add-expense.yaml` is an end-to-end flow for a real device (`maestro test .maestro`), not yet run.

A scripted browser tour of the same code (with the database and native services replaced) captured 36 screens and sizes, with no page errors or horizontal overflow. It is not part of this project and is not an Android test.

## Family
Home → Family (or Account → Family members). Add people and optional groups, pick a member when adding an entry, and filter History by member. Reports can be Overall, Family-wise, one group or one person. Members share the household's accounts and budgets, so a single person's report leaves those out, and a member's balance is their income minus their expenses to date. Entries without a member belong to you. This is one phone's record: there are no separate logins or syncing between phones.

## Reports
Statistic tab → download icon (or Account → Export, backup and restore). Pick a month or a date range, then download or share a PDF or an Excel file (.xlsx with Summary, Transactions, Categories, Daily, Accounts and Budgets sheets). The first download asks for a folder; Android may not allow the Download folder itself, so use or create a subfolder or Documents. Budgets appear only when the period matches the budget's period (weekly budgets are omitted). Excel groups digits in thousands, not lakhs.

## Design
3D style: raised cards, extruded buttons, pie chart, ring gauges and entrance and touch animations (`src/components/three.tsx`, `src/theme`). See `ExpenseFlow UI design.pdf`.

## Updating an installed copy
Build the new APK the same way and open it on the phone. Make a JSON backup first. If Android refuses to install over the old app, the signing keys differ: back up, uninstall, install, restore.

## Not included / not verified
- No APK has been compiled or run on a phone or emulator yet; Android behaviour (biometrics, notifications, share sheet, file picker, keyboard, rotation) is untested.
- Missing from the original brief: receipt attachments, language selection, date/number format choice, timezone setting (the phone's is used), profile photo or optional online account, custom recurrence beyond "every N", R8 minification, database encryption, screenshot blocking, separate component tests and most end-to-end journeys.
- Some screens in the brief are combined into one (detail and edit; search inside History).
- Recurring entries are recorded when the app is opened, not in the background.
- Changing currency changes the symbol only.
- `npm audit` reports 14 moderate advisories in dependencies; none high or critical.

## Before release
Install on a real phone · add an expense, restart, confirm it persists · test PIN, biometrics, notifications, backup and restore · use your own signing key · test a small phone, a tablet and landscape · publish the privacy policy.
