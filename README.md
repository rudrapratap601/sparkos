# SPARK OS · personal workspace

SPARK OS is a private goal, habit and study workspace for one owner. The same deployment works on your laptop and as an installed app on Android.

| Part | What runs it | Cost on the free plans |
|---|---|---|
| Web app (Android installs it from Chrome) | Vercel static hosting | Vercel Hobby |
| `/api/spark` — owner login, sync, backups, AI wording | One Vercel Function ([source](./api/spark.js), [logic](./server/spark.mjs)) | Vercel Hobby |
| Database | Neon Postgres, schema `spark`, created automatically | Neon Free: 100 projects, 100 CU-hours and 1 GB per project |
| Optional AI wording | Groq, called only from the Vercel Function | Groq free limits; SPARK caps itself at 30 calls/day |

Nothing in this folder creates accounts, pushes to GitHub, deploys or installs anything by itself. Use fictional entries until your setup checks out.

## 1 · Create your owner login (on your laptop)

1. In this project folder run `npm ci`, then `npm run owner`.
2. Enter your email and a new password of at least 12 characters. The password is typed invisibly and is never stored in plain text.
3. Copy the three printed lines — `SPARK_OWNER_EMAIL`, `SPARK_OWNER_PASSWORD_HASH`, `SPARK_SESSION_SECRET` — into a password manager. Never commit them, put them in a file inside the repository, or paste them into chat.

There is no public registration screen. Only this email and password can sign in.

## 2 · Put the code in your GitHub repository

Use your private repository (for example `rudrapratap601/sparkos`). Commit the extracted source at the repository root, including the `api`, `server`, `scripts` and `focus-guard` folders. The [ignore list](./.gitignore) keeps builds, exports, personal CSV/PDF files and environment files out. If the repository already contains files, review the differences before committing; do not overwrite history.

## 3 · Create the Vercel project and connect Neon

1. In [Vercel → Add New → Project](https://vercel.com/new), import the GitHub repository. Keep the repository root as the root directory and choose the **Other** preset if asked. The [Vercel configuration](./vercel.json) supplies the build, output folder and security headers.
2. Add the database: in the Vercel project open **Storage**, create or connect a **Neon** Postgres database on the free plan, and connect it to the **Production** environment. This adds `DATABASE_URL` automatically. Alternatively, create a project at [neon.com](https://neon.com), copy its pooled connection string, and add it yourself as `DATABASE_URL`.
3. In **Settings → Environment Variables → Production**, add the three owner values from step 1. Optional: `GROQ_API_KEY` (see below), `GROQ_MODEL` (default `openai/gpt-oss-20b`), `SPARK_AI_DAILY_LIMIT` (default `30`). None of these may start with `EXPO_PUBLIC_` — they are server-only.
4. Deploy (or **Redeploy** after changing variables). A production build stops with a clear message if a required value is missing.
5. Open the **production** URL and sign in. The first request creates the `spark` schema: workspace, restore points, sessions, sign-in throttling and AI usage tables. A new account starts empty.

Use one dedicated Neon database for SPARK. The first successful sign-in binds the database to your owner email; signing in with a different owner email is refused.

## 4 · Install on Android

1. Open the same production HTTPS URL in **Chrome** on your phone (not Incognito or an in-app browser).
2. Tap **⋮ → Add to Home screen → Install** (or **Install app**), open SPARK from the home screen and sign in with the same email and password.
3. Check sync: add a temporary goal on the laptop, then open the phone app (it syncs on open, on reconnect, after edits and about every 45 seconds while you use it). Put the phone in airplane mode, make a change, reconnect and confirm the laptop receives it.

Each browser profile keeps its own offline copy. Changing domain, browser or clearing site data starts a fresh local copy (your synced data returns after sign-in; device-only reflections do not). The first sign-in on a device needs the internet. Sync runs while the app is open, not as an Android background job.

## Optional: Groq AI wording and roadmap suggestions

SPARK's recommendations are computed locally by rules and work without AI. Groq only rewrites the visible recommendations into a short coaching message, and on the Roadmap it can suggest names for a plan's quarters, months or weeks and items for a week checklist.

1. Create a key at [console.groq.com](https://console.groq.com) → API Keys, and add it in Vercel as `GROQ_API_KEY` (Production). Redeploy.
2. In SPARK open **Settings → AI coach wording → Allow on this device**, or accept the prompt the first time you tap **Where do I start?**
3. What is sent: the titles, reasons and evidence labels of the recommendations on screen (these can include goal, habit and activity names) and your greeting name. Roadmap suggestions send only that plan's title and outcome, the title of the plan above it and the period names. Never sent: reflections, synced notes, email, password, raw history. Groq may keep request logs for a limited period for abuse monitoring under its policy. Groq's free tier has its own per-day limits; when reached, SPARK simply shows its own wording.
4. Roadmap: **Suggest with AI** (in **Break down**) fills only the empty fields, and **Suggest items with AI** (in a week plan) adds unticked items. Nothing is saved until you press **Add** or **Save**. These buttons appear only when the server has a key, use the same per-device permission, and count towards the same daily limit.

## Security model

- Owner-only login checked by the Vercel Function against a slow scrypt password hash. Repeated failures are throttled per network address and overall.
- The web app keeps its session in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie that page scripts cannot read; the optional APK stores a token in Android secure storage. Sessions last 30 days after last use. **Settings → Sign out on all devices** revokes every session. Rotating `SPARK_SESSION_SECRET` (then redeploying) also signs everything out.
- To change your password, run `npm run owner` again, replace `SPARK_OWNER_PASSWORD_HASH` in Vercel and redeploy. Keep the same `SPARK_OWNER_EMAIL`.
- `DATABASE_URL` and the Groq key exist only on the server. The browser talks only to its own origin; there is no third-party script, tracking or analytics.
- This is not end-to-end encryption: someone with access to your Vercel or Neon account, or to an unlocked device, can read synced data. Use strong account passwords and two-factor authentication on GitHub, Vercel and Neon.

## How your information is handled

| Item | Where it goes |
|---|---|
| Goals, calendar, habits, logs, sessions, checks, settings | One versioned JSON document in Neon (`spark.workspace`), plus an offline copy in IndexedDB (web) or SQLite (APK). |
| Device-only reflections | Stay on that browser or installation. Never sent to the server, Groq, exports or restore points. |
| A reflection you explicitly sync | **Reflection → Sync this reflection → Confirm**. Stored with the workspace; **Stop syncing this note** keeps a local copy and removes it from the account on the next sync. Never sent to Groq. |
| Restore points | Up to 30 in `spark.snapshots`: the first change of each UTC day, manual points and a safety copy before every restore. Reflections, synced notes and running timers are excluded. |
| Dismissed recommendations, AI consent, greeting name, study timing, study windows for Draft week, shield sites, whether achievements show | Local to the device. |

### Sync, conflicts and recovery

- Edits merge automatically when two devices change different items. If both change the same item while offline, **Settings** offers **Keep this device** or **Use account version**.
- **Settings → Create restore point** / **View restore points → Restore → Confirm restore** replaces the shared workspace after saving a safety copy. Finish any running timer and sync every device first.
- Keep an independent copy too: **Settings → Export workspace** (web) downloads an unencrypted file; store it privately, outside the repository.
- Limits: one sync request must stay under about 4 MB (Vercel's request limit), which is years of normal personal use. Neon's free compute sleeps after 5 idle minutes; SPARK only polls while the app is visible and recently used, so a few hours of daily use stays well inside 100 CU-hours a month.

## What's on Today

- **Recommended for you** — the top three items from the recommendation engine, each with one action button, the reason and an evidence label. Dismiss hides an item until tomorrow. **Review** lists everything.
- **Clock and motivation** — live time, how much of your waking day remains (from your routine), and a daily quote; tap refresh for another.
- **Daily habits** — one-tap **+step** and **✓ complete**, streaks and a 7-day strip per habit. The sidebar shows today's habit count.
- **Logging time (StudyOS timing, the default)** — time your sessions in StudyOS (the home card's **Open StudyOS**). When you finish a goal activity, tick it (or tap its clock): SPARK asks **how long did you work on it?** with the planned time pre-filled and quick choices (30 min to 2 h). **Done · log** records the time as study time for its goal and roadmap item and marks it done; **Log time, keep it open** records partial work; **Done without logging time** just ticks it. Responsibilities tick straight away. **More options** opens the full **Log session** form (distraction/idle minutes, study method, tomorrow's recall question).
- **Settings → Study timing → SPARK timer** (per device) brings back SPARK's own focus timer with music and the desktop shield instead.

## Planning the week

- **Plan → Draft week** opens a planner instead of filling your week on its own:
  - **When can you study?** Each day gets an on/off switch and up to six time windows — one per study block if you like (e.g. 08:35–09:20, 10:45–12:30, 20:45–22:30). Times can be typed as 9:20, 920, 9.20 or 9pm; an empty extra window is ignored. Blocks go only inside these windows, around everything already on the calendar, never on past or busy days. SPARK remembers the windows for each weekday on that device, so next week you only adjust what changed. The copy button on a day copies its windows to every day.
  - **What to plan:** each unfinished goal shows how many blocks its pace needs this week (remaining target ÷ weeks left, minus blocks already planned); change the number with − and +. Roadmap items without a calendar time can be included; an item with a day stays on that day.
  - **Block length:** **Whole window** (the default) makes each free window one block of exactly its length, so your own study blocks become the plan; or a fixed 30 min to 2 h with 10 minutes between blocks. **Most blocks a day:** 1–6. Blocks are spread evenly over the week.
  - The draft appears dashed on the calendar to move, accept one by one, or **Accept all**. Anything that did not fit is named in a message.
- The **Today** tab always opens on today. Looking at another date in Plan no longer changes it; Today's own arrows still preview other days.

## Roadmap

The **Roadmap** tab plans a year top-down and tracks it bottom-up: year → quarter → month → week (a checklist).

- Every plan belongs to a category. You start with Engineering, Academics (BCA) and Health.
- **Categories** lets you add more, rename, recolour, give each an icon, reorder, archive (hidden, history kept) or delete. Deleting a category first moves its plans to another one.
- **Habits beside categories:** in **Categories**, link habits to a category (for example Daily walk → Health). The lane shows how many of the last 7 days met each habit's target. Habits never change plan percentages.
- **Desktop timeline:** each category is a lane across the year's weeks, with a line marking today. **Phone:** a month-by-month glance. **Outline:** the whole tree, with checklists; it opens around today (the current quarter, month and week) and fully for a year you plan ahead.
- Tap any slot to add a plan.
- **Break down** names a plan's quarters, months or weeks in one step.
- **Rename in place** in the Outline: the pencil (desktop) or a long press on the title.
- **Move:** change a plan's period in its editor and everything under it moves too — each sub-plan to the same position, dated items to the same weekday. On the desktop timeline you can also drag a week, month or quarter plan to another slot in its lane.
- **Duplicate** copies a plan with its active sub-plans and unticked items into the same period.
- A week plan can **carry unfinished items** to next week.
- **Templates:** a week plan can be copied to next week or **repeated for the next 4 weeks** (checklist copied unticked, same weekdays); a month plan can be **copied to next month** with its week plans. Weeks that already hold the same plan are skipped.
- **Undo** for 15 seconds after deleting, breaking down, copying, duplicating, moving, dragging or closing a week. Undo works by record, so edits made in the meantime (or on another device) stay.
- **Progress:** week checklists roll up into months, quarters, years and category totals. Items with minutes (for example, ones you scheduled) weigh by their minutes; others weigh the average. A plan can instead follow a number you track or a SPARK goal; a goal-based plan stops counting when its period ends, so past periods keep their result.
- **On track / behind / ahead** compares progress with how much of the period has passed.
- **Zoom:** Year, Quarter, Month, Week or Outline (or tap a quarter, month or week label on the timeline).
- **Week view:**
  - give each checklist item a day with one tap, or drag it to another day with the mouse (desktop);
  - open an item to **add it to the calendar** as a timed block (it shows in Plan and Today);
  - when every block for an item is finished, the item ticks itself;
  - **study time:** an item's editor shows the focus minutes logged on it. **Log a study session** there (or pick the item in **Log session**) to record time from StudyOS or elsewhere; timer sessions on a block made from the item count automatically. Study time never ticks an item.
- **Day view:** tap a day's name in the Week or Month view to see that day's roadmap items, its calendar blocks, and this week's items without a day to pull in.
- **Weekly review** (Week view, or the Today card on your review day): carry over, finish or drop each unfinished item; set next week's focus per category; add one private journal line.
- The **Today** screen shows a "Roadmap · this week" card with today's items.
- **Year review** (Year view toolbar, or **Review → Open year review**): overall and per-category progress, quarter bars, one square per week that shows when you finished items, streaks, and which category needs attention.
- **Suggest with AI** is optional — see the Groq section above.
- Weeks run Monday to Sunday (ISO). Each week belongs to the month holding its Thursday, so 2027 has 52 weeks and W1 is 4–10 January.
- Roadmap data syncs like everything else. The workspace format is now version 4 (2 added the roadmap, 3 links calendar blocks to items, 4 adds chapters, category icons, habit links and import markers).
  - Older data upgrades automatically.
  - Once a device saves a newer version, the server refuses saves from an out-of-date copy of the app, so it can't strip what it doesn't know. Reloading that copy fixes it.

## Habit history import

**Track → Import habit history** (or **Settings → Import habit history**) brings in daily values from a spreadsheet you kept before SPARK.

- The CSV needs a `Date` column (YYYY-MM-DD) and one column per habit, named like `Naam jaap (repetitions)`, `Exercise & walk (minutes)` or `Sleep (hours)`. Choose the file, or paste the text on a phone.
- The preview shows every column before anything changes. Each column becomes a new habit (with a daily target suggested from your last four weeks) or goes into an existing habit with the same unit; you can skip any column.
- `NO` counts as a zero day, `UNKNOWN` or an empty cell stays empty, and hours are stored as minutes (shown as hours for hour-sized habits).
- A value such as `3.45` in an hours column could mean 3.45 hours or 3 h 45 min. Those are **held for review** until you choose **Decimal hours** or **Hours.minutes**; values far outside the usual range are held too.
- Days you have already logged are never overwritten, and importing the same file again adds nothing twice.
- **Undo this import** removes only the values it added that you have not changed since, and the habits it created if nothing else is logged for them.
- A study/work column stays its own habit; it is not turned into focus sessions.

## Journey: chapters, trends and milestones

**Review → Open journey** (or **Settings → Chapters and journey**).

- **Chapters** group a part of life, such as a semester. Add goals and habits to a chapter in its editor.
- **Close chapter** picks what continues (habits are ticked by default) and where it goes: a new chapter (named for you, e.g. Semester 4 → Semester 5), another open chapter, or none. Everything not carried forward is archived: it leaves Today, Goals, Track, planning and recommendations, but its history stays and the closed chapter's summary (goals, habit consistency, focus) is measured over its own dates. **Reopen chapter** brings it all back.
- **Long-term trends:** the last 12 months of focus time, each habit's share of days on target with its average, and roadmap items finished. Arrows compare the last three months with the three before, and only appear once there is earlier data.
- **Milestones:** streaks of 7, 30, 100 and 365 days, lifetime totals in round numbers, days on target, focus hours, roadmap items and completed goals — the closest three with progress bars, and the ones reached with their date. **Hide** turns achievements off on that device.

## Recommendation engine

Deterministic and explainable ([source](./engine.ts)); it reads structured records only — never reflections — and never changes data until you tap an action. It ranks, keeping at most one or two items of each kind:

| Signal | Example |
|---|---|
| Learning checks due | “Test recall · Python lists” |
| Habit streak or minimum at risk | “Keep your 6-day Naam Jaap streak — 300 repetitions to go” |
| Habit slipping week over week | “Daily walk: 3/7 days, down from 6/7” |
| Goal pace (even pace from start to deadline) | “Build a portfolio site · off track — next open slot Tuesday 9:15 AM” |
| Goal with nothing planned for 7 days | “Plan the next Python block” |
| Unfinished activities from the last two weeks | “Reschedule 3 unfinished activities” |
| Today overloaded | “Today's plan doesn't fit — use Busy day” |
| Better time of day (28-day completion history) | Pattern, labelled as not proof |
| Low focus quality in rated sessions | “Protect your next study block” |
| Problem-first vs explanation-first results | Experiment, needs at least 3 valid checks each |
| Habit that coincides with more study (28 days, at least 5 days each way) | Pattern, labelled as not proof |


**Roadmap week pace.**
- When a week plan falls behind an even pace through the week, you get a "Catch up on …" suggestion. It shows items done, days left, how many a day finishes the week, which items slipped or have no day, and the item to start with.
- Its button opens that item (to give it a day or a calendar slot), or opens the week if the item is already planned for today or later.
- A week plan with no checklist gets an "Add items" nudge. Plans measured by a number or a goal compare their percentage with the even pace.
- At most two week suggestions show at once. Nothing shows on a Monday morning, and only today is judged.
- The Today card marks each week plan on track, behind or ahead.

**Roadmap beyond this week.**
- From Friday, a category with work this week but no plan for next week gets "Plan next week", which opens the weekly review.
- The current month or quarter plan gets "… is behind" once a quarter of the period has passed and progress trails time. It says how many weeks or months are planned and which are still open.
- A category with an active plan but nothing finished for two full weeks gets a "quiet" nudge to plan or open this week.

## Appearance and shortcuts

Use the sun/moon in the top bar, or **Settings → Appearance**. The cream and espresso themes crossfade and respect the system's reduced-motion setting. Change the greeting name under **Settings → Greeting name** and save. **Ctrl K** / **⌘ K** or the magnifier searches pages, activities, goals and habits (never reflections).

## Focus and coaching

- **Start focus** runs SPARK's optional timer: mark interruptions and idle intervals as they happen, play the bundled ambient loop, and adjust times before saving. Quality is the share of recorded time left after logged distraction and idle time — not a measure of mastery.
- **Review → Goal coaching** charts each goal against an even pace; dashed lines are short projections from the last seven days when there is enough data. **Ask coach** gives local, rule-based answers.
- **Optional desktop Chrome site blocker:** review the [companion](./focus-guard/guard.js), open `chrome://extensions`, enable Developer mode, **Load unpacked**, and select the folder with the [extension manifest](./focus-guard/manifest.json). Click its icon on your SPARK tab to pair, then choose sites under **Distraction shield** during a SPARK timer. Blocking ends when the timer pauses, finishes or expires, or when you close the tab or click the icon.
- **Android distractions:** **Settings → Digital Wellbeing & parental controls → Focus mode**. A web app cannot silently block other Android apps.

## Optional standalone Android APK

Skip this if the Chrome install works for you. The APK talks to the same Vercel API and needs a rebuild for app updates.

1. In a clean checkout run `npm ci`, `npx eas-cli@latest login` and `npx eas-cli@latest init` (keep the same Android package and signing key for upgrades).
2. In your Expo project, add `EXPO_PUBLIC_SPARK_API_URL` = your production URL (for example `https://sparkos.vercel.app`, no trailing slash) to the **preview** environment. This value is public; never add server secrets to Expo.
3. Run `npx eas-cli@latest build --platform android --profile preview`, then open the private build link on your phone and install. The [build profile](./eas.json) produces an internal APK. The local `build:android` script only checks bundling; its output is not installable.

## Development and checks

Node 24 and npm.

- `npm run build:web` then `npm run preview` — a **local-only demo** at <http://127.0.0.1:4381/> with sample data and no API.
- `npm run dev:api` — the same page with the real API. It uses `DATABASE_URL` if set, otherwise a temporary in-memory Postgres; owner values come from your shell environment.
- `npm run check` — TypeScript. `npm test` — model, roadmap, journey and habit import, the week planner, recommendation engine, API with in-memory Postgres, and the shield fixture; with the demo running, set `SPARK_BROWSER_TEST=1` for Chrome layout, touch, offline, calendar, roadmap (including drag and drop), import, chapters and transfer tests.
- `npm run test:sync` — the real API handler with in-memory Postgres and two Chrome sessions: owner login, wrong password, offline edits, conflict choice, private and synced notes, restore, AI consent and roadmap AI suggestions with a fake Groq, and sign-out on all devices. No Neon, Vercel or Groq credentials are used, so this is not a test of your hosted accounts or a physical Android phone.

[Neon plans](https://neon.com/docs/introduction/plans) · [Vercel Functions](https://vercel.com/docs/functions/runtimes/node-js) · [Groq models](https://console.groq.com/docs/models) · [Groq rate limits](https://console.groq.com/docs/rate-limits) · [Chrome web apps on Android](https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DAndroid) · [Digital Wellbeing](https://support.google.com/android/answer/9346420?hl=en) · [EAS internal builds](https://docs.expo.dev/build/internal-distribution/)
