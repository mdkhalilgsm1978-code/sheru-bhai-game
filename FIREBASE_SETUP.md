# 🌍 Firebase Setup — Global Leaderboard for Sheru Bhai

Out of the box the game runs in **Local Mode**: everything works, and the
leaderboard shows only your own real records. Follow these steps once to turn
on the **world leaderboard** with anonymous accounts and server-verified
scores. No coding needed — just clicking and copy-pasting. 🦁

You will need a Google account. The whole thing takes about 15 minutes.

---

## Step 1 — Create a Firebase project

1. Go to <https://console.firebase.google.com> and sign in.
2. Click **Add project** (or **Create a project**).
3. Name it something like `sheru-bhai`, then click **Continue**.
4. Google Analytics is optional — you can turn it **off** to keep things
   simple. Click **Create project** and wait for it to finish.

## Step 2 — Add a Web app and copy its config

1. On the project home page, click the **`</>`** (Web) icon to add a web app.
2. Give it a nickname like `Sheru Bhai Web`. You do **not** need Firebase
   Hosting for the Android app (tick it only if you also want a web version).
3. Click **Register app**. Firebase shows a code block with a
   `firebaseConfig` object — keep this tab open.
4. In this project, open **`www/js/firebase-config.js`** and replace the line

   ```js
   window.SHERU_FIREBASE_CONFIG = null;
   ```

   with your config, like this (use **your** values):

   ```js
   window.SHERU_FIREBASE_CONFIG = {
     apiKey: "AIza...",
     authDomain: "sheru-bhai.firebaseapp.com",
     projectId: "sheru-bhai",
     storageBucket: "sheru-bhai.appspot.com",
     messagingSenderId: "123456789012",
     appId: "1:123456789012:web:abcdef0123456789"
   };
   ```

   > The `apiKey` here is just an identifier for your project, not a secret
   > password. Your data is protected by the security rules and the score
   > function you deploy in Step 5.

## Step 3 — Turn on Anonymous sign-in (only this one)

Players get an account automatically — no email, no password, no sign-up form.

1. In the Firebase console left menu: **Build → Authentication**.
2. Click **Get started**.
3. Open the **Sign-in method** tab.
4. Click **Anonymous**, switch it **Enable**, and click **Save**.
5. Leave every other provider (Email, Google, etc.) **disabled**.

## Step 4 — Create the Firestore database

1. Left menu: **Build → Firestore Database**.
2. Click **Create database**.
3. Choose a location near your players (for example `asia-south1` for
   Bangladesh/India, or `us-central1`). This cannot be changed later.
4. Choose **Start in production mode** and click **Create**.
   (Production mode starts locked down — our rules in Step 5 open exactly
   what the game needs, nothing more.)

## Step 5 — Deploy the rules and the score function

This installs:

- **`firestore.rules`** — players can only edit their own display profile;
  nobody can write a score directly.
- **`functions/index.js`** — `submitScore` (checks every score is physically
  plausible, blocks duplicates, writes the leaderboard) and
  `claimDailyReward`.

You need the Firebase CLI once. On any computer with Node.js:

```bash
npm install -g firebase-tools
firebase login
cd sheru-bhai            # this project folder
firebase use --add       # pick the project you created in Step 1
cd functions && npm install && cd ..
firebase deploy --only firestore:rules,firestore:indexes,functions
```

> **Blaze plan note:** Cloud Functions require the **Blaze (pay-as-you-go)**
> plan. For a small game the free monthly allowance inside Blaze normally
> covers everything, so the bill stays at $0 — but Google does ask for a
> billing card to enable it. In the console: **Upgrade** (bottom of the left
> menu) → **Blaze**. Firestore and Anonymous Auth themselves work on the
> free Spark plan; only the functions need Blaze.
>
> If you skip the functions for now, still deploy the rules
> (`firebase deploy --only firestore:rules,firestore:indexes`) — but scores
> will not reach the global board until `submitScore` is deployed.

## Step 6 — Test it

1. Run the game (`cd www && python3 -m http.server 8080`) or install a fresh
   APK build.
2. The badge on the menu should change from **● Local Mode** to
   **● Online • Global**.
3. Play a game, then open **🏆 Leaderboard** — your verified score should be
   on the Global board with your username, avatar and flag.
4. In the Firebase console → **Firestore Database**, you can see the data:
   - `users/{uid}` — your profile + verified best score/coins/level
   - `leaderboards/allTime/entries/{uid}` — all-time board
   - `leaderboards/daily-YYYY-MM-DD/entries/{uid}` — today's board (UTC)
   - `leaderboards/weekly-YYYY-Www/entries/{uid}` — this week's board
   - `processedSessions/…` — the anti-duplicate ledger

## How it behaves day to day

- **Offline?** Scores queue on the device and submit automatically when the
  connection returns. The badge shows **● Offline** meanwhile.
- **Same player, same identity:** the anonymous account is remembered on the
  device, so a player's rank follows them between sessions. (Uninstalling
  the app or clearing its data creates a fresh anonymous account.)
- **Cheating:** a modified client still cannot write leaderboard entries —
  only `submitScore` can, and it rejects impossible scores (for example more
  points or items than the session length allows) and duplicate sessions.

## Optional later: App Check

When the game is public and growing, consider **App Check** (console →
**Build → App Check**) to make sure requests really come from your app. It is
not required to launch.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Badge stays **Local Mode** | `www/js/firebase-config.js` still has `null`, or the config has a typo. Check `apiKey`, `projectId` and `appId` are filled in, then rebuild/reload. |
| Badge shows **Offline** | The device has no connection. Scores will sync when it reconnects. |
| Leaderboard says it could not reach the global board | Anonymous sign-in is not enabled (Step 3), Firestore is not created (Step 4), or the rules/functions are not deployed (Step 5). |
| `firebase deploy` asks to upgrade | Functions need the Blaze plan — see the note in Step 5. |
| Score not on the board after a game | Check **Firestore → processedSessions** and the functions log (`firebase functions:log`). Very short games (under 5 seconds) are not submitted as verified scores. |
