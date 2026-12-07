# 📚 Study Dashboard

A website version of my Notion study dashboard: tasks, courses with chapters and a sidebar of widgets you can customize. Up to about 10 friends can sign in with Google. Each person only sees their own data.

**Stack:** Next.js + Tailwind (hosted free on Vercel), Supabase for the database and Google sign-in.

## What's in it

- **Tasks & To-dos:** status (To-do, Active, Done), one **Context** field (your courses plus your own contexts like Personal, Chores, Lab prep, Bachelor project), priority (Urgent, High, Normal, Low) and a due date with Overdue / Today / Tomorrow labels. Done tasks are hidden; "Show done" lets you move one back.
- **Due soon** strip above the tasks for anything overdue, due today or tomorrow.
- **Courses:** each course has an icon, a color, a semester (S1, S2 or whole year) and chapters. Click a chapter's label to move it along To-do → Active → Ready → Mastered (red, blue, green, gold). Right-click the label to pick a status directly. Drag the grip to reorder. Each course also has one note.
- **Years and semesters:** adding a year creates Semester 1 and Semester 2. Whole-year courses show in both. Add a resit period (herexamens) and tick which courses are in it. The selector at the top of the dashboard picks which one you see.
- **Sidebar widgets:** image (upload or link, optional polaroid style), semester countdown (same design as the Countdown embed, with your own colors), link buttons, progress chart per course, and a checklist. Add, remove, edit and drag them into the order you like.
- **Themes:** Light (default), Dark and Paper. See [Adding a theme](#adding-a-theme).

## Try it without a database (demo mode)

```bash
npm install
echo "NEXT_PUBLIC_DEMO_MODE=1" > .env.local
npm run dev
```

Open http://localhost:3000. It fills in sample data and keeps it in your browser only. Remove that line from `.env.local` when you connect Supabase.

## Setup

You only need to do this once. Everything here is free.

### 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com), sign in and click **New project**. Pick a region close to you (for example *West EU (Ireland)* or *Central EU (Frankfurt)*) and save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**, paste the whole contents of [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Still in the SQL editor, add yourself to the allowlist (use lowercase):
   ```sql
   insert into public.allowed_emails (email) values ('your.name@gmail.com');
   ```
   Do the same for every friend you want to let in. To remove someone, `delete from public.allowed_emails where email = '...';`
4. Open **Project Settings → API Keys** (or the **Connect** button at the top) and copy:
   - the **Project URL** (`https://xxxx.supabase.co`)
   - the **Publishable key** (`sb_publishable_...`). The older "anon" key works too.

### 2. Create Google sign-in credentials

1. Go to the [Google Cloud Console](https://console.cloud.google.com/) and create a new project (for example "Study Dashboard").
2. Open **APIs & Services → OAuth consent screen** (called **Google Auth Platform** in newer versions). Choose **External**, fill in the app name and your email, and save. Under **Audience**, add yourself and your friends as **test users**, or click **Publish app**. Only basic profile and email are requested, so publishing doesn't need a review.
3. Open **Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins:** `http://localhost:3000` and later your Vercel address, for example `https://study-dashboard.vercel.app`
   - **Authorized redirect URIs:** `https://<your-project-ref>.supabase.co/auth/v1/callback` (Supabase shows this exact address in the next step)
4. Copy the **Client ID** and **Client secret**.
5. In Supabase, open **Authentication → Sign In / Providers → Google**, turn it on, paste the Client ID and secret and save.

### 3. Tell Supabase where the site lives

In Supabase, open **Authentication → URL Configuration**:

- **Site URL:** your Vercel address (use `http://localhost:3000` until you deploy)
- **Redirect URLs:** add `http://localhost:3000/**` and `https://<your-vercel-address>/**`

### 4. Run it on your computer

```bash
cp .env.example .env.local   # then fill in the two values from step 1.4
npm install
npm run dev
```

Open http://localhost:3000 and click **Continue with Google**. The first time you sign in, you get a school year with two semesters, two starter contexts and three widgets.

### 5. Put it online with Vercel

1. Go to [vercel.com](https://vercel.com), sign in with GitHub and click **Add New → Project**. Import this repository.
2. Under **Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with the same values as `.env.local`.
3. Click **Deploy**. When it's done, copy the address and add it to Google (step 2.3, JavaScript origins) and Supabase (step 3).

Every push to `main` deploys automatically.

## How privacy works

- You never store passwords. Google handles sign-in, Supabase handles sessions.
- Every table has **row level security**: the database itself only returns rows that belong to the signed-in user, and only while their email is on the allowlist.
- Sign-ups from emails that aren't on the allowlist are blocked by the database.
- Uploaded images go into a private storage bucket, in a folder per user, and are shown through links that expire.
- The publishable key in the website is meant to be public. It can't get past the security rules above. Never put the `service_role` / secret key in this project.

## Adding a theme

1. In [`src/app/themes.css`](src/app/themes.css), copy one of the theme blocks, give it a new name, for example `[data-theme="forest"]`, and change the colors.
2. Add it to the list in [`src/lib/themes.ts`](src/lib/themes.ts): `{ id: "forest", name: "Forest", mode: "light" }`.

It then shows up in **Settings → Theme**.

## Project layout

```
supabase/schema.sql          database tables, security rules and allowlist
src/proxy.ts                 keeps you signed in and sends signed-out visitors to /login
src/app/login                Google sign-in page
src/app/auth/callback        finishes the Google sign-in
src/app/(app)/page.tsx       dashboard
src/app/(app)/courses        years, semesters, courses and chapters
src/app/(app)/settings       theme, course columns, contexts
src/lib/data.tsx             loads and saves all data
src/components/widgets       sidebar widgets
src/app/themes.css           theme colors
```

## Ideas for later

Exam calendar, Pomodoro/focus timer, study streak, "next deadline" widget, quick notes box, browser notifications or a daily email for due tasks.
