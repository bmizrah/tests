# הבית שלנו – family app

Family app for a family of six (two parents, two teens, two younger kids – see `app/src/seed.ts`).
Gamified chores + homework, reward shop, shared family goal, and a shared Shufersal shopping list.
The user is new to Claude Code: explain steps simply, in Hebrew, one step at a time.

## Where things run
- Server runs on the family's Windows laptop, from the `bayit\app` folder of a local clone.
- Exposed to the family via **Tailscale Funnel** on port 8787 (never store the URL in the repo).
- On that laptop PowerShell blocks `npm.ps1` → always tell the user to use **`npm.cmd`**.
- Server control on the laptop: double-click files in `app\scripts\windows\` (`update.cmd` = pull+install+build+restart, `status.cmd`, `restart.cmd`, `install-autostart.cmd` = Task Scheduler task `BayitServer`, runs hidden when the computer boots (S4U – no one has to sign in; also at logon as a safety net), runs `serve.ps1` = watchdog that restarts the server if it crashes or stops answering (notes in `app\data\watchdog.log`), log in `app\data\server.log`; install/remove need **Run as administrator**, `status.cmd` shows "Starts on: Boot + Logon").
- Backups (`server/backup.ts`): daily JSON of the family data to `app/data/backups` and `%OneDrive%BayitBackups` (or `BACKUP_DIR`); restore from ⚙️ Settings. Not included: config.json, photos, catalog.
- Children's codes (🔑, optional): a parent sets them in ⚙️ Settings (`kidPins` in config.json, hashed); a device opens a child once (`sessions.member_id`), a parent's PIN opens any child; the server checks `actorOf(action)` against it.
- A parent changes their own PIN in the app: ⚙️ Settings → 🔒 (current PIN first; only that PIN changes). `npm run setup` resets everything (family code too) and signs every device out.
- Notifications (`server/push.ts`, `public/sw.js`, `src/components/PushSettings.tsx`): Web Push; VAPID keys + phone subscriptions live in kv (`vapid`, `pushSubs`), never in the repo. Turned on per phone: parent in ⚙️ Settings, child in the Family tab. Sent after actions (diff of the state) and on a minute timer (activities, rides, evening tasks – real clock, not in test mode). iPhone: only from the home-screen app.
- Test mode for playing with the kids: parent → ⚙️ Settings → 🧪 (bottom) (server snapshot + restore, reset activity). In test mode the app clock can jump ahead (`lib/clock.ts`: always use `clockNow()` / `clockDate()` / `dayKey()` for "now" in shared code, never `Date.now()` / `new Date()`); after a jump the test can only end by restoring.

## Layout
- `app/src` – React + TypeScript + Vite + Tailwind PWA, Hebrew RTL
  - `logic/reducer.ts` – all state changes; shared by browser (optimistic) and server (authoritative). `requiresParent` decides which actions need a parent PIN.
  - `lib/game.ts` – points, levels, streaks, chore rotation; `taskPoints` = per-child (age-adjusted) points
  - `lib/wallet.ts` – pocket money + savings math ("bank of dad": deposits track the real S&P 500, dad's gift = as much as deposited on the gift date)
  - `lib/market.ts` – S&P 500 closes (FRED series SP500, synced by the server into `state.market`) – shared so browser and server value savings alike
  - `lib/schedule.ts` – family board (📅 classes, lessons, events, rides). Parents-only items (💑) live in kv `agenda` on the server, never in the shared state
  - `agePack.ts` – age-appropriate task pack parents can add
  - `components/Reminders.tsx` – 📌 reminders for children (no coins; `state.reminders`): parents in "משימות ופרסים", kids on top of home
  - `taskLibrary.ts` – parents' library of ready-made chores/routines (category, age, [teen,kid] points); used ones marked, no duplicates
  - `games/` – 🎮 games room (Family tab): `checkers.ts`, `fourRow.ts`, `ttt.ts`, `reversi.ts`, `ships.ts`, `memory.ts`, `bulls.ts`, `word.ts`, `backgammon.ts`, `chess.ts` = pure rules + computer player (alpha-beta, time-limited); `shell.tsx` = setup, frame, players, result, personal records (localStorage); `rng.ts` = seeded random (same cards/dice on both phones), `sfx.ts` = sounds (Web Audio); `matches.ts` = phone-to-phone games (`state.matches`, the reducer replays and accepts only legal moves, push "your turn")
  - `screens/TaskBoard.tsx` – parents' task board: per child (`KidBoard`), all children grid (`TaskGrid`), quick actions sheet
  - `screens/WeekPlan.tsx` – 📆 the week at a glance: load per child (balance), children × days, one day in detail, who has each turn each day (this week / next)
  - `screens/` – ChildApp (kid/teen skins), ParentApp, Family, Shopping, Wallet (kid money + parent wallets), Settings (parents), Rewards (parent tab "משימות ופרסים" → 🎁)
- `app/server` – Node (≥22.13) HTTP server: SQLite (`node:sqlite`) in `app/data`, Server-Sent Events for live sync, family code + parent PIN auth, daily Shufersal catalog sync
- `docs/DECISIONS.md` – product/tech decision log. **Update it whenever a decision is made.**
- `docs/SERVER.md` – install/hosting guide for the laptop

## Commands (in `app/`)
- `npm run build` – type-check + build UI (`dist/`) + server (`dist-server/`)
- `npm run setup` – set family code and parent PINs (writes `app/data/config.json`)
- `npm start` – run server on :8787
- `npm run dev` – UI with hot reload, proxies `/api` to a running server

## Shufersal
- Prices: public price-transparency site, store 413 "שופרסל ONLINE" (`server/shufersal.ts`).
- No official cart API. Product page: `https://www.shufersal.co.il/online/he/p/P_<barcode>` (verified);
  barcodes starting `7290000` use a shortened code (`7290000066318` → `P_66318`).
- Deals: PromoFull (catID=4) synced daily into the `promos` table; `/api/products/deals` = deals on what the family buys.
- Whole list → cart: bookmarklet in `src/lib/shufersalCart.ts` calls the site's own `miglog.cart.addBulk` (→ `/cart/addGrid`),
  entry `{productCode:'P_…', quantity, sellingMethod:null}` (works for unit and by-weight). The call "succeeds" even when products weren't added – the real
  per-product result is `miglog.cart.modifications[].statusCode` (success / noStock / …). Items not reported as success are retried one by one.
  Coupons: the bookmarklet reads `/my-account/coupons/my-coupons` (+ `/promotionPopup/<promotionCode>` for the eligible P_ codes),
  activates (`POST /my-account/coupons/activate-coupon {couponCode}` via the site's $.ajax) the ones covering cart items, and posts the list
  to `/api/coupons` with a key (`kv couponToken`, only lets it store coupons). Never store the Shufersal password.
  On a computer inside the tailnet Chrome blocks that post (private address) → a purple button opens the app with `#coupons=…`.
  The code lives in the bookmark itself → after changing it, the parent must re-install the bookmark.
  The list arrives in `#bayit=` (the site logs a harmless jQuery error on that hash) and on the clipboard as `BAYIT:[…]`.

## Rules
- Never commit `app/data` (family code hash, PINs, family data), secrets, URLs or personal details.
- UI text in Hebrew; reward habits/effort, never grades; no sibling leaderboards (see DECISIONS.md).
