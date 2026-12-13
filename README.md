# 🦁👑 SHERU BHAI: From Beggar to Billionaire


**Version 1.6.0** — device account (one account per device, auto-detected, no Gmail/Google sign-in) with cloud save to `players/{uid}`; includes v1.4.3 pause fix.

**Version 1.4.3** — premium AI 3D art: 10 outfit sprites, mansion home + street gameplay backgrounds, glossy icon/item/power-up sprites, Tax Man villain, reference-matched home screen.
**Catch Money. Collect Gold. Upgrade Your Life. Become the King!**

A fast, colourful mobile catching game. Sheru starts with nothing. Move him
left and right to catch falling banknotes, gold coins and diamonds, grab
power-ups, dodge the Tax Man, earn lifetime coins, unlock richer and richer
outfits — and climb all the way from **Poor Sheru** to **Ultimate Emperor**.

## ✨ Features

- **4 game modes**
  - 💵 **Classic** — endless catching with 3 hearts
  - ⏱️ **Time Challenge** — 60 seconds, catch as much as you can
  - 🪙 **Gold Rush** — 45 seconds of raining gold and diamonds
  - 🔥 **Survival** — faster and faster, more Tax Men every wave
- **10 levels & outfits**, from Poor Sheru to Ultimate Emperor, with level-up
  rewards and a wardrobe to choose your look
- **Power-ups** — Magnet, Double Coins, Shield, Slow-Mo and more, shown as
  live HUD chips with countdowns
- **Daily missions** (7 fresh every day) and **9 achievements**, all with
  coin rewards to claim
- **7-day daily reward calendar** with streaks — Day 7 pays 1,500 coins
- **Profile** — username, 6 avatars, country flag, full stats grid
- **Leaderboard** — Global / Daily / Weekly / All-Time with a gold-silver-bronze
  podium. Works in **Local Mode** out of the box (your own real records only,
  never fake players) and becomes a real world leaderboard once Firebase is
  connected (see [FIREBASE_SETUP.md](FIREBASE_SETUP.md))
- **Server-verified scores** — with Firebase on, scores are submitted to a
  Cloud Function that checks plausibility and dedupes sessions, so the global
  board cannot be forged from the client. Offline sessions queue and sync
  automatically when you reconnect
- Music & sound-effect toggles, pause/restart, keyboard + drag + on-screen
  button controls, safe-area aware mobile layout (max-width app column)

## 🎮 How to play

1. Tap **PLAY** and pick a mode.
2. **Drag** on the screen, hold the **◀ ▶** buttons, or use the
   **Arrow keys / A D** to move Sheru. **Esc / P** pauses.
3. Catch 💵 banknotes, 🪙 gold coins and 💎 diamonds for coins and score.
4. Dodge 🧾 the **Tax Man** — he steals coins and a heart (unless your
   Shield is up!).
5. Every coin you earn counts toward your **lifetime coins**. Hit a level
   threshold to level up, unlock the next outfit and claim a reward.
6. Finish daily missions, claim your daily reward, and climb the leaderboard.

## 👑 Levels & economy

| Level | Title | Lifetime coins needed |
|------:|--------------------|----------------------:|
| 1 | Poor Sheru | 0 |
| 2 | Hard Worker | 500 |
| 3 | Small Shop Owner | 2,000 |
| 4 | Businessman | 5,000 |
| 5 | Millionaire | 15,000 |
| 6 | Multi-Millionaire | 35,000 |
| 7 | Billionaire | 75,000 |
| 8 | Corporate Tycoon | 150,000 |
| 9 | Royal King | 300,000 |
| 10 | Ultimate Emperor | 750,000 |

- Coins caught in a game add to both your spendable **coins** and your
  **lifetime coins** (which drive levels).
- Mission, achievement and daily-reward claims add spendable coins only —
  they never inflate your level.
- Daily rewards (Days 1–7): 100, 200, 300, 500, 750, 1,000, 1,500 coins.
  Miss a day and the streak restarts at Day 1.

## ▶️ Run locally

No build step and no CDN — plain HTML/CSS/JS. From the project root:

```bash
cd www
python3 -m http.server 8080
```

Then open <http://localhost:8080> in a browser (use device toolbar / a phone
on the same Wi-Fi for the real feel). Or from the root: `npm start`.

> Opening `www/index.html` as a `file://` page also works for local play,
> but a local server is recommended (Firebase needs http/https).

## 📱 Android APK via GitHub Actions

The game is wrapped with [Capacitor 6](https://capacitorjs.com)
(`com.tanvir.sherubhai`, web assets in `www/`).

1. Push this project to GitHub.
2. Create a release tag, e.g. `git tag v1.1.1 && git push origin v1.1.1`
   (or run the **Build & Release Sheru Bhai APK** workflow manually and type
   a version).
3. GitHub Actions installs Node 20 + Java 17, adds/syncs the Android
   platform, stamps the version (`versionCode = major×10000 + minor×100 + patch`),
   builds the APK and publishes a GitHub Release with it attached.
4. Download `SheruBhai.apk` from the release and install it on Android.

**Signed release builds:** add these repository secrets and the workflow
automatically builds a signed release APK instead of a debug one:

| Secret | Value |
|---|---|
| `KEYSTORE_HEX` | Your release keystore file encoded as hex (`xxd -p release.keystore \| tr -d '\n'`) |
| `KEYSTORE_PASSWORD` | Keystore password |
| `KEY_ALIAS` | Key alias (e.g. `upload`) |
| `KEY_PASSWORD` | Key password |

Without the secrets you still get an installable `SheruBhai-debug.apk` for
testing. Keep the same keystore for every release so updates install cleanly
over the previous version.

## 🌍 Global leaderboard (Firebase)

Local Mode needs zero setup. For the world leaderboard — anonymous accounts,
Firestore boards, server-verified scores — follow the friendly step-by-step
guide in **[FIREBASE_SETUP.md](FIREBASE_SETUP.md)**. Summary: create a Firebase
project, add a Web app, paste its config into `www/js/firebase-config.js`,
enable **Authentication → Anonymous** only, create Firestore, and deploy the
included rules + functions.

## 🗂️ Project structure

```
sheru-bhai/
├── www/                        # the game (Capacitor webDir)
│   ├── index.html              # all screens + overlays
│   ├── css/style.css           # premium cartoon mobile UI
│   └── js/
│       ├── firebase-config.js  # null = Local Mode; paste config for global
│       ├── config.js           # levels, modes, power-ups, rewards
│       ├── audio.js            # music + sound effects
│       ├── storage.js          # save/load, records, state shape
│       ├── character.js        # Sheru + background drawing
│       ├── firebase.js         # anonymous auth, leaderboard, sync queue
│       ├── game.js             # gameplay engine
│       ├── ui.js               # screens, HUD, missions, wiring
│       └── main.js             # boot
├── functions/index.js          # submitScore + claimDailyReward (Cloud Functions)
├── firestore.rules             # clients can never write scores directly
├── firestore.indexes.json
├── firebase.json               # firestore + functions + hosting (www)
├── capacitor.config.json       # com.tanvir.sherubhai / Sheru Bhai
├── package.json
└── .github/workflows/release.yml   # tag → signed/debug APK → GitHub Release
```

## 🔒 Fair play

- The client can only write its own display profile (username, avatar,
  country, flag, outfit). Scores, coins and level on the server are written
  exclusively by the `submitScore` Cloud Function after plausibility checks
  (score/items per second caps, item-breakdown consistency) and session
  dedupe.
- No fake leaderboard players, ever: Local Mode shows only your own real
  records, and Global Mode shows only verified submissions.


## Unity Ads (v1.6.0, Android APK only)

Local Capacitor plugin in `plugins/unity-ads/` wraps the Unity Ads
Android SDK 4.12.5. Game ID `800527439`; placements
`BP_Banner_Android` (bottom of menu screens, never gameplay),
`BP_Rewarded_Android` (revive once per game, 2x session coins,
free 500 coins on the Daily screen with a 4-hour cooldown), and
`BP_Interstitial_Android` (leaving game over, every 3rd finished
game, never after a rewarded ad). Web build is a no-op: no ads,
ad buttons hidden. Rewards are granted only on the SDK COMPLETED
callback.

**Test mode:** `ADS_TEST_MODE = true` in `www/js/ads.js` — flip that
one constant to `false` for real ads once the Unity project is
approved. CI installs the plugin with `npm install ./plugins/unity-ads`
before `npx cap sync android` (see `.github/workflows/release.yml`).
