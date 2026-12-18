# Family Plan

A phone-first web app for one family ski week: one day at a time, shared live between phones, usable with no signal.

It is a static app (Vite, React, TypeScript, Tailwind) with a small Supabase backend. The trip itself is private: it is **not** in this repository in readable form. `public/seed.enc` is the encrypted trip, and the key travels only in the private setup link.

## How the family joins

1. Open the family link, or point the phone camera at the QR code on the Family screen.
2. Type a name, pick a colour, tap **Join**. No password, no email.
3. Pick who you are (so your packing list and what to wear show first), then tap through or skip the four tour cards.

To keep it on the phone: iPhone, Share, **Add to Home Screen**. Android, browser menu, **Install app**. After that it opens with no signal, and ticks or messages made offline are sent when signal returns.

**iPhone only:** the Home Screen app keeps its own storage, apart from Safari, so it opens on the Join screen again. Do this once:

1. In Safari, where you already joined, open **Settings** (your initial, top right) and tap **Copy my key**.
2. Add the app to the Home Screen and open the new icon.
3. Tap **Paste** under "Already joined on this phone?". You carry on as the same person, with your ticks and messages.

The key is your personal pass. It also opens the plan as you in another browser or on a second device. Whoever has it acts as you, so keep it to yourself. Typing the family code again also works, but it adds you a second time: the admin can remove the spare entry on the Family screen.

## Pictures

- Photos at the top of days and pages are the ones from the trip PDF.
- The small drawings (chalet, skis, fondue pot, Aston) are original to this app: `src/ui/art.tsx`. A drawing on a restaurant card is a symbol of the food, not a picture of the place.
- Faces and moments are the family's own: add your photo in **Family, Edit**, and post photos in the chat. The newest one shows on the **Moments** tile on Today.

Three kinds of link exist, each from its own code:

| Link | Who | Can do |
| --- | --- | --- |
| Admin | Dru | Everything: edit times, add, delete, lock a day, approve, reset |
| Family | Mum, sister, brother | Tick, vote, comment, chat, suggest, pack, set booking status, add shared costs |
| Friend | The friend who books tables | Sees restaurant booking tasks and the brief only. No chat, no money, no schedule |

The admin creates, copies and switches off codes under **Family, Invite codes**. Switching a code off stops new joins. People who already joined stay in until removed from the member list.

## How to edit the plan (admin)

- **Move a block**: drag the time on the left of a block, or tap the block and use the `+15 min` style buttons. Everything after it slides by the same amount, so travel time and gaps are preserved. Turn "Slide everything after it" off to move one block alone.
- **Warnings**: if a lesson, lunch table, dinner table or the last lift no longer fits, an amber card says what is wrong and offers a one tap fix.
- **Add, duplicate, delete, reorder, change type or text**: tap a block. Delete has an undo.
- **Restaurant for a meal**: Eat, tap a place, pick the day, **Choose**. The timeline travel time and the booking tracker follow.
- **Activity**: Do, tap one, pick the day and time, **Add**. Warnings show first (adults only, dog cannot come, alcohol, last lift).
- **Last lift**: type it in each morning on the day screen. It is never guessed.
- **Lock a day** to stop accidental edits. **Approve** a day so the family knows it is final.
- **Advisor**: one tap replans (Mum tired, brother tired, snow storm, link lift closed) show the exact changes before you apply them. The advisor follows fixed rules over the saved research. It is not a live AI.

Family members cannot change times. The same actions send a suggestion instead: the family votes, the admin approves, and the change is applied.

## How to reset seed data

In the app, as admin: **Settings, Reset the plan**.

- *Reset the plan, keep chat and expenses*: days, restaurants, bookings and lists go back to the loaded version. Ticks, votes, comments and booking statuses are cleared.
- *Reset everything*: also clears chat, photos, expenses and statuses.

To load a new version of the trip (after editing the private seed sources):

```bash
npm run seed            # validates seed-private/*.ts, writes seed-private/seed.json and public/seed.enc
# deploy, then open the private setup link once:
#   https://<site>/setup#code=<admin code>&k=<contents of .seedkey>
```

`seed-private/` and `.seedkey` are ignored by git on purpose. Keep them somewhere safe: without them the encrypted seed cannot be rebuilt.

## What is real and what is not

- Facts come from the family PDF plan and from official pages, each stored with its source link and the date it was checked. Anything not verified is labelled **to confirm**.
- Weather, snow and lift status are **links** to the official pages. The app shows no live data of its own.
- Reminders fire while the app is open or was recently open. For alarms with the app closed, export the calendar file (Share, or Settings): the alarms then belong to the phone. Push notifications with the app closed are not built.
- Prices that were not published are left empty and counted as "no figure yet". Nothing is estimated.

## Run it locally

```bash
npm install
npm run server          # local backend with a fictional demo trip. Codes: ADMIN1, FAMILY1, FRIEND1
npm run dev             # http://127.0.0.1:5173/join/ADMIN1
```

With the private seed present, `SEED=real npm run server` serves the real trip locally.

## Tests

```bash
npm test                # unit and integration (Vitest): timeline rules, conflicts, reminders, calendar, money, permissions, advisor, store sync
npm run test:e2e        # browser tests at phone size (Playwright, needs Chrome): join, tick, time slide, restaurant, activity, chat, friend page, offline, exports
```

Set `CHROME_PATH=/path/to/chrome` if Playwright cannot find Chrome. The browser tests start both local servers themselves and use the fictional demo trip only.

## How it is built

- `src/sync/store.ts`: local-first store. Every change is applied on the phone at once, saved in IndexedDB, queued, and pushed when online. Other phones get a small "changed" ping over Supabase Realtime and pull what is new. A polling fallback covers a dropped connection.
- `src/lib/timeline.ts`: the pure rules for moving blocks, conflicts and travel. `src/advisor/engine.ts`: the advisor rules.
- `supabase/migrations/001_bozel_family_plan.sql`: a private `bozel` schema plus public `bozel_*` functions. No table is reachable from the browser. Every call checks a session token and the caller's role. `src/sync/permissions.ts` mirrors those rules for the interface and the local test server.
- `server/dev-server.ts`: a local stand-in with the same contract, used for development and tests.
- `src/sw.js` plus the plugin in `vite.config.ts`: the service worker that keeps the whole app offline.

## Deploy

Static build, any host. On Vercel: root directory `family-plan`, framework Vite, output `dist`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` on the host (see `.env.example`). Both are public values by design. `vercel.json` adds the single page rewrite and `noindex` headers.

## Remove the backend after the trip

Everything the app created lives in the `bozel` schema and in public functions named `bozel_*`. `supabase/remove.sql` drops all of it and nothing else. Run it in the Supabase SQL editor of the project that hosts it, then delete the Vercel project.
