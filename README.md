<p align="center"><img src="public/brand/stacked-light.png" alt="studydough" width="240"></p>

# studydough

A website version of my Notion study dashboard: tasks, courses with chapters and a sidebar of widgets you can customize. Friends sign in with Google or with an email and password. Each person only sees their own data.

**Stack:** Next.js + Tailwind (hosted free on Vercel), Firebase Authentication and Cloud Firestore on the free Spark plan. Firebase doesn't pause when nobody uses it, so it keeps working through the summer.

## What's in it

- **Tasks & To-dos:** status (To-do, Active, Done), one **Context** field (your courses plus your own contexts like Personal, Chores, Lab prep, Bachelor project), priority (Urgent, High, Normal, Low) and a due date with Overdue / Today / Tomorrow labels. Done tasks are hidden; "Show done" lets you move one back.
- **Due soon** strip above the tasks for anything overdue, due today or tomorrow.
- **Phone notifications:** a morning overview of your day and a reminder before tasks are due (see [Phone notifications](#7-phone-notifications-optional)).
- **Courses:** each course has an icon, a color, a semester (S1, S2 or whole year) and chapters. Click a chapter's label to move it along To-do → Active → Ready → Mastered (red, blue, green, gold). Right-click the label to pick a status directly. Drag the grip to reorder. Each course also has one note.
- **Years and semesters:** adding a year creates Semester 1 and Semester 2. Whole-year courses show in both. Add a resit period (herexamens) and tick which courses are in it. The selector at the top of the dashboard picks which one you see.
- **Sidebar widgets:** image (upload or link, optional polaroid style), semester countdown (same design as the Countdown embed; quick styles, theme colors that follow your theme, or your own color for the background, gradient, numbers, text and bar), link buttons, progress chart per course, checklist, **focus timer** (Pomodoro, or a Stopwatch for free study that counts hours and minutes; both save your study time per course), **study streak**, **weekly study time per course**, **daily goal ring** (count focus minutes, sessions, tasks or chapters, with your own target, days and color), **quick notes** (a scratchpad that saves itself), **quote or study tip**, **timeline** (upcoming deadlines as dots colored by priority; hover to see the tasks), **photo slideshow** (up to 5 photos), **clock**, **weather** (Open-Meteo, no account needed), **embed** (Spotify, YouTube, calendars…), **habit tracker** (every day or a few times a week per habit; the chart button opens stats with streaks, how much of your goal you reach, your strongest weekday, a year overview and a month calendar to tick days you forgot), **water** (count your glasses, and get a notification to drink after every so many minutes of studying, with your own goal, time, text and sound, in four designs), **reading progress** (current books and page), **today's plan** (what your exam plan says for today, tick blocks off right there), **next exams** (days left and how ready you are), **friends** (who is studying now and this week's ranking), **studying now** (friends studying at this moment with their picture and how long, live; a compact version shows only the pictures) and **focus sounds** (rain, waves, fireplace, wind, brown and white noise, made in the browser so nothing is downloaded).
- **Layout:** drag widgets by their grip to reorder them or move them to another area, drag a widget's corner to resize it, and drag a sidebar's inner edge to make it wider. Settings > Layout adds a left sidebar, a top bar and a bottom bar, switches the course cards between List, 2 columns, 3 columns and Masonry, and has a Compact density. Course cards fold down to a progress bar with the arrow next to their name, and you can drag them by their grip to change the order (except in Masonry, which arranges them itself so the columns stay even).
- **Focus mode:** press Z (or the button on the focus timer) for a calm full-screen timer with your timeline, sounds and other widgets; friends who are studying now are at the top. "Pop out timer" opens a small always-on-top timer window (Chrome and Edge).
- **Break QR code:** on a break, a small QR button next to the timer opens a code to scan with an app blocker (Foqos on iPhone, Kairos on Android), so your apps unlock for the break. The first time, it asks if it should open by itself from then on: on every break, when you stop and when you leave a study room (Settings > Timer; not on a phone, which can't scan its own screen). The code always stays the same. The links are in `src/lib/appBlockers.ts`.
- **Exams tab:** add your exams (course, date, time, room) and plan the days before them. Split each day into one block, morning and afternoon, or morning, afternoon and evening (or name the parts yourself). Click + to plan a chapter, a review of a chapter or the whole course, or anything else, then drag blocks to other days. Auto-fill spreads the chapters you still need over the free spots before each exam and keeps the last day for reviewing. Export PDF prints the plan. Exam days are marked in red, and clicking a day's number opens the whole day. Ticking a block off moves its chapter one status forward (unticking puts it back). Block out rest days, like every Sunday or a single date, and Auto-fill skips them. Share sends only your exam days (never the plan): show them to friends on Social, give a share code, or copy them as text.
- **Timetable tab:** your week of classes, Monday to Friday (or the whole week). Add classes by hand, or paste a calendar link (TimeEdit, Google Calendar, Outlook, any iCal/.ics) under **Calendar links** and it stays up to date by itself. Classes whose name matches one of your courses get that course's icon and color. The **Today's classes** widget shows what's on today and what's next.
- **Add forgotten time:** studied without the timer? **Add time** in My Day adds up to 8 hours at a time to a course, chapter, lesson or task, on today or an earlier day.
- **Study history:** **History** in My Day shows everything you ever studied in one timeline, by day and by course. Edit the time, course, day or rating, or remove it (with Undo).
- **Stats tab:** a **week recap** (study time, days, chapters ready, tasks done, top courses) that you can copy as text, download as an image or share, plus total study time, study days, your best hours (by hour of the day or by weekday) and a study-day heatmap of the last 12 months, per course or for everything.
- **Command palette:** press Ctrl+K (⌘K on a Mac) and type to jump to a page, course or semester, switch theme, start the timer, mark a task done or create a new task.
- **Recurring tasks:** daily, every weekday, weekly or monthly. Finish one and the next appears with the next due date.
- **Confetti:** a small burst when a chapter becomes Ready, a big one for Mastered.
- **Keyboard shortcuts:** press `?` (or the keyboard button in the bottom-right corner) to see them all. Ctrl+K command palette, N new task, F focus timer, Z focus mode, H show done, [ ] switch semester, D light/dark, 1–7 switch pages.
- **Share a course:** open a course on the Courses page and click Share to get a code. A friend clicks Import course, pastes the code and gets the same course and chapters with their own progress.
- **Social tab:** turn on sharing and give friends your code. You see who is studying right now, a weekly leaderboard (study time and streaks), and everyone's chapter progress. Your tasks and notes are never shared. **Study rooms:** start a room, share its code, and everyone in it runs one focus timer together and sees who's there. What you're working on, your own break and your timeline are only yours, and the same on all your devices. Click someone in the room to add them as a friend, no code needed. Your focus time goes into your own stats.
- **Getting started:** new accounts pick a starter layout (University student, Deep focus, Study with friends or Minimal) and get a short tour. Both are in Settings > Getting started too.
- **Icons:** like Notion, every course, context and link can have an emoji, an icon from over 6,000 searchable icons ([Lucide](https://lucide.dev) and [Tabler](https://tabler.io/icons), both MIT licensed; anatomy like lungs, teeth and bones included), or your own uploaded picture. Icons can use a tag color or your own color. Browse by section (Study picks, Health, Math, Science…), and your recently used icons sit at the top. After updating `@tabler/icons`, run `node scripts/build-tabler-icons.mjs` to rebuild the icon data.
- **Colors:** every color picker (courses, contexts, habits, books, timetable, goal ring) has the theme's nine colors plus **+** for your own color; your recent own colors stay next to it.
- **Special pages:** a [404 page](src/components/notfound) with a rolling scoop you can eat and throw, an [error page](src/components/dough) where the dough exploded (open `/crash-test` to see it), and an [offline page](src/app/offline/route.ts) that the service worker shows without internet, with a game where the scoop jumps over rolling pins. The picture in link previews is `src/app/opengraph-image.png`.
- **Themes and fonts:** Light (default), Dark, Paper, Arcade (bright and playful), Neon (Arcade on dark), Ocean, Forest, and three bordeaux themes: Bordeaux (cream with wine red), Wine (dark) and Rosé (blush pink), plus Notion's Default, Serif and Mono fonts, and a Regular/Bold setting for icons. See [Adding a theme](#adding-a-theme).

## Try it without a database (demo mode)

```bash
npm install
echo "NEXT_PUBLIC_DEMO_MODE=1" > .env.local
npm run dev
```

Open http://localhost:3000. It fills in sample data and keeps it in your browser only. Remove that line from `.env.local` when you connect Firebase.

## Setup

You only need to do this once. Everything here is free. You need a Google account.

### 1. Create the Firebase project

1. Go to the [Firebase console](https://console.firebase.google.com/) and click **Create a project** (or **Add project**). Name it, for example, "study-dashboard". You can turn Google Analytics off.
2. Stay on the free **Spark** plan. Don't add billing.

### 2. Turn on sign-in

1. In the left menu, open **Build → Authentication** and click **Get started**.
2. Under **Sign-in method**, enable **Google** (pick your email as the support email) and save.
3. Click **Add new provider**, enable **Email/Password** and save. (Leave "Email link" off.)

### 3. Create the database

1. Open **Build → Firestore Database** and click **Create database**.
2. Pick a location close to you, for example `eur3 (europe-west)`. You can't change it later.
3. Choose **Start in production mode**.
4. Open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules) and click **Publish**. These rules make sure each user can only read and write their own data.

   > Whenever `firestore.rules` changes in this repo, paste it in again and click **Publish**. New features (like sharing courses and the Social tab) won't work until you do.

### 4. Get the web config

1. Click the gear icon → **Project settings** → **General**. Under **Your apps**, click the **</>** (Web) icon.
2. Give it a nickname, leave Firebase Hosting unticked, and click **Register app**.
3. You'll see a `firebaseConfig` block. Copy `.env.example` to `.env.local` and fill in `apiKey`, `authDomain`, `projectId` and `appId`:
   ```
   NEXT_PUBLIC_FIREBASE_API_KEY=AIza...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=study-dashboard-xxxx.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=study-dashboard-xxxx
   NEXT_PUBLIC_FIREBASE_APP_ID=1:1234567890:web:abcdef
   ```
   These values are meant to be public. The security rules are what protect the data.

### 5. Run it on your computer

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with Google, or create an account with email and password. The first time, you get a school year with two semesters, two starter contexts and three widgets.

### 6. Put it online with Vercel

1. Go to [vercel.com](https://vercel.com), sign in with GitHub, click **Add New → Project** and import this repository.
2. Under **Environment Variables**, add the four `NEXT_PUBLIC_FIREBASE_...` values from `.env.local`.
3. Click **Deploy**.
4. Back in Firebase, open **Authentication → Settings → Authorized domains** and add your Vercel address (for example `study-dashboard.vercel.app`). Without this, Google sign-in won't work on the live site.

Every push to `main` deploys automatically. Send the link to your friends and they can make an account.

### 7. Phone notifications (optional)

Settings › Notifications sends a **morning overview** (exams, planned study blocks and tasks due today or late) and a **due soon** reminder before a task or to-do is due, at the times each person picks. They're real push notifications, so they arrive with the app closed. On Android they work in Chrome; on an iPhone or iPad (iOS 16.4 or later) only after **Share › Add to Home Screen**, opened from there.

A GitHub Action (`.github/workflows/notifications.yml`) runs `scripts/notify/send.mjs` and sends them. Set it up once, then do [On time](#10-on-time-notifications):

1. Make a key pair on your computer: `npx web-push generate-vapid-keys`. It prints a public key and a private key.
2. On Vercel (Project › Settings › Environment Variables), add `NEXT_PUBLIC_VAPID_PUBLIC_KEY` with the **public** key, then redeploy. Until then, Settings › Notifications says notifications aren't set up yet.
3. On GitHub (Settings › Secrets and variables › Actions › New repository secret), add:
   - `VAPID_PUBLIC_KEY`: the same public key;
   - `VAPID_PRIVATE_KEY`: the private key (never commit it or put it on Vercel);
   - `FIREBASE_SERVICE_ACCOUNT`: in the Firebase console, **Project settings › Service accounts › Generate new private key**, and paste the whole JSON file. Never commit this file.

If you ever make a new key pair, everyone has to turn notifications on again.

Try it with **Actions › Notifications › Run workflow** (tick "Only log what would be sent" to send nothing). Without the secrets the workflow does nothing. What was sent is kept in the `push_state` collection, which the app can't read.

### 8. Spotify account in the Spotify widget (optional)

The Spotify widget can use a Spotify link (works for everyone) or **My Spotify account**: log in with Spotify and the widget shows what's playing on any of your devices (phone, desktop app, this browser) and controls it, and it can play in the browser itself (Spotify's Web Playback SDK). **Compact** in the widget's settings puts it all on one slim row, handy in focus mode. It uses Spotify's login for browser apps (PKCE), so there's no secret and no server; the login stays in the browser.

1. Go to the [Spotify developer dashboard](https://developer.spotify.com/dashboard), log in and click **Create app**. Any name and description.
2. **Redirect URI:** `https://studydough.vercel.app/spotify-callback` (your own address + `/spotify-callback`). For trying it on your computer, also add `http://127.0.0.1:3000/spotify-callback` and open the app on 127.0.0.1 instead of localhost.
3. Under **Which API/SDKs are you planning to use?** tick **Web API** and **Web Playback SDK**, then save.
4. Copy the **Client ID** (not the secret) and add it on Vercel as `NEXT_PUBLIC_SPOTIFY_CLIENT_ID`, then redeploy.
5. **User Management** in the app's settings: add the name and Spotify email of everyone who may log in, yourself too.
6. On Vercel, add `SPOTIFY_USERS`: the studydough login emails of those same people, separated by commas (for example `me@gmail.com, friend@gmail.com`), then redeploy. Only they see the **My Spotify account** choice; everyone else keeps the link mode. Only hashes of the addresses end up in the website, never the addresses. Without `SPOTIFY_USERS`, everyone sees the choice.

Spotify's rules for apps like this (2026): at most **5 people** can log in, they need **Spotify Premium**, and more needs Spotify's extended access, which is only for registered businesses.

### 9. New users on Discord (optional)

Posts a message in a Discord channel when someone new joins, with the total number of users. The Notifications Action checks for new users every time it runs, so with [On time](#10-on-time-notifications) set up it comes within about 5 minutes. Only numbers are sent, never names or email addresses.

1. In Discord, in a server and channel only you can see: **Edit channel › Integrations › Webhooks › New webhook**, then **Copy webhook URL**. Anyone with this address can post in the channel, so keep it private.
2. On GitHub (Settings › Secrets and variables › Actions › New repository secret), add:
   - `DISCORD_WEBHOOK_URL`: that address;
   - `FIREBASE_SERVICE_ACCOUNT`: the same key as in step 7, if you haven't added it yet.

Try it with **Actions › New users (test) › Run workflow**, which posts a test message.

### 10. On-time notifications

GitHub's own schedule isn't reliable: it skips most runs of a job that should run every few minutes, and in practice starts it about every 4 to 6 hours. Runs started from outside do start right away, so a free timer, [cron-job.org](https://cron-job.org), starts the Action every 5 minutes.

1. On GitHub, make a [fine-grained token](https://github.com/settings/personal-access-tokens/new): **Repository access › Only select repositories ›** this one, and **Permissions › Repository permissions › Actions › Read and write**. Nothing else. Note when it expires: notifications are late again after that until you make a new one.
2. On cron-job.org, create a cronjob:
   - **URL:** `https://api.github.com/repos/JolanMartens/study-dashboard/actions/workflows/notifications.yml/dispatches`
   - **Schedule:** every 5 minutes
   - **Advanced › Headers:** `Authorization` = `Bearer ` followed by the token, `Accept` = `application/vnd.github+json`, and `Content-Type` = `application/json` (without it, cron-job.org can refuse the job as "malformed")
   - **Advanced › Request method:** `POST`, **Request body:** `{"ref":"main"}`
   - Turn on the notification for when the job fails.
3. Click **Test run**. A 2xx answer is good, and a new run shows up under **Actions › Notifications**.

Only put the token in cron-job.org, never in the code. With it someone could start or stop this repository's Actions, but not change the code or read the secrets.

### 11. Kairos testers (optional)

While the Kairos app is in closed testing, people can sign up for it in the break popup with their Google account's email address. `/kairos` on your site (for example `https://studydough.vercel.app/kairos`; there's no link to it in the app) shows who did, and only you can open it.

1. Publish [`firestore.rules`](firestore.rules). Until then the popup only says "In closed testing".
2. Open `/kairos`. It shows a path like `admins/abc123`. In the Firebase console, open **Firestore Database › Start collection**, name it `admins`, use the last part of that path as the document ID, and save (no fields needed).
3. When someone signs up: copy the addresses on `/kairos` into the email list of your closed test in the Play Console, check that the link is your test's join link and click **Send the link**. They see it in the app and, if they have notifications on, get a push within about 5 minutes (`scripts/notify/kairos.mjs`, part of the Notifications Action).

With [Discord](#9-new-users-on-discord-optional) set up you get a message when someone signs up, without their address.

## Where the reads and writes come from

Open `/usage` on your site (for example `https://studydough.vercel.app/usage`; there's no link to it in the app) to see which features read and write the most, today, yesterday or over 7 days. Google's own Usage Insights page can't show this, because it leaves out the live connection the app uses.

- Every browser counts its own reads and writes and adds them to a shared total per day (`usage/{day}`), at most once an hour. Only totals are stored, no names.
- Publish [`firestore.rules`](firestore.rules) first, otherwise nothing is saved.
- It's an estimate. The exact totals are in the Firebase console under **Firestore › Usage**. The notification job and the console itself aren't counted here.
- The code is in `src/lib/usage.ts`. A new database call should get a `countReads` or `countWrites` next to it.

## Privacy and GDPR

- A privacy policy lives at `/privacypolicy` and is linked from the sign-in page, the account menu and Settings. Set `NEXT_PUBLIC_PRIVACY_OWNER` (your name) and `NEXT_PUBLIC_PRIVACY_CONTACT` (an email address for privacy requests) in Vercel so the page shows who runs the app. The text is a template that matches how the app works; it isn't legal advice.
- New accounts accept the policy when signing up (the time is saved on the account). Existing accounts see a one-time notice.
- Settings > Privacy & your data has **Download my data** (everything as a JSON file) and **Delete my account** (removes all data, the Social summary, shared courses and the login).
- No analytics, ads or tracking cookies, so no cookie banner is needed. YouTube embeds use youtube-nocookie.com.

## How privacy works

- You never store passwords yourself. Google sign-in goes through Google, and email passwords are stored and hashed by Firebase.
- All data lives under `users/{your id}/...` in Firestore. The [security rules](firestore.rules) only let a signed-in user read and write their own branch, so nobody can see anyone else's tasks or courses, and nobody can list other users.
- Anyone with the link can create an account, but a new account starts empty and can only see itself.
- **Sharing a course** stores only its name, icon, color and chapter titles under a random code. People need the code to open it, and nobody can list all codes.
- **Calendar links** are saved in your account. The server route `/api/ics` fetches them for your browser (calendar sites block direct requests); it stores and logs nothing, only allows public http(s) addresses and caps files at 3 MB.
- **The phone widget link** (Settings > Phone widget) is off until you make one. Whoever has that long random link can read your study minutes of the last two weeks, your course names and your streak. Turning it off deletes that copy. It needs the current `firestore.rules`.
- **Study rooms** are readable by anyone signed in who has the room code: the room name, the timer and the name, photo and last-seen time of the people in it. You can only add or remove yourself, and the room is deleted when its creator leaves last.
- **The Social tab** is off until you turn it on. Then a small summary (name, study time, streak, chapter counts per course, and whether your focus timer is running) is readable by people who have your friend code. Turning it off deletes that summary.
- Want to see who signed up, or remove someone? Use **Authentication → Users** in the Firebase console.

## Free plan limits

The Spark plan includes 1 GiB of storage, 50,000 reads and 20,000 writes per day for Firestore, which is far more than 10 students need. To stay well below the limits even on busy days:

- **Saves are bundled.** The screen updates instantly, but changes go to Firestore about 1.5 seconds after you stop (at most 6 seconds while you keep going). Ten edits to the same row become one write. Hiding or closing the tab saves right away, and anything that didn't make it out before the tab closed is sent the next time you open the app.
- **Opening the app only downloads what changed.** Each browser keeps a copy of your data (IndexedDB) and asks Firestore only for rows changed since last time. Every row the app writes carries a server time (`_u`), and deleted rows stay behind as tiny tombstones (`_del`) for 30 days so your other devices notice the delete. Every 3 days the app compares the number of rows per table and downloads only the tables that differ; everything is downloaded fully once a month, and the copy is removed when you sign out.
- **Reordering** only rewrites the row that moved, the Friends widget listens for changes instead of asking every minute, and your public profile is only written when something friends can see changed.
- **Signs of life** (you're online, you're in a study room) go out every 10 minutes, once per browser however many windows are open. Friends count you as online for 12 minutes after the last one.
- **Your side of a study room** (what you're working on, your break, your timeline) is one field on your own user document, `room_me`. Each action is one write, and your other devices only listen to it while you're in a room.
- **Windows of the app in the same browser** tell each other about changes directly, without the database.

Study room timers and invites still go out instantly. If a limit were ever reached, Firebase stops accepting requests until the next day. It never charges you without billing set up.

## Testing locally without a real project

The [Firebase emulators](https://firebase.google.com/docs/emulator-suite) can stand in for Auth and Firestore:

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-study
```

Then use these values in `.env.local`: any API key and app ID, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-study`, and `NEXT_PUBLIC_FIREBASE_EMULATOR=1`.

## Adding a theme

1. In [`src/app/themes.css`](src/app/themes.css), copy one of the theme blocks, give it a new name, for example `[data-theme="forest"]`, and change the colors.
2. Add it to the list in [`src/lib/themes.ts`](src/lib/themes.ts): `{ id: "forest", name: "Forest", mode: "light" }`.

It then shows up in **Settings → Theme**.

## Project layout

```
firestore.rules              database security rules (paste into the Firebase console)
src/lib/backend/firebase.ts  sign-in and database code
src/lib/backend/demo.ts      demo mode with sample data
src/app/login                sign-in page (Google or email and password)
src/app/(app)/page.tsx       dashboard
src/app/(app)/courses        years, semesters, courses and chapters
src/app/(app)/settings       theme, course columns, contexts
src/lib/data.tsx             loads and saves all data
src/components/widgets       sidebar widgets
src/app/themes.css           theme colors
```

## Ideas for later

Browser notifications or a daily email for due tasks.
