# Scaling, security and launch: what changed

*Branch `preview`, 18–19 December 2026. Everything below is in the code; the checklist at the end is what only you can do (consoles and settings).*

**Important order:** the app on `preview` works with both the old and the new database rules. The app on `main` does **not** work with the new rules (sharing courses, creating rooms, adding friends would fail). So: test on preview, merge `preview` into `main`, and **right after** deploy the new rules (step 3 of the checklist).

---

## 1. Protection against bad actors

| What | Where | What it does |
|---|---|---|
| **Ban switch** | `firestore.rules` (`notBanned()`) | A document `banned/{uid}` blocks every write from that account immediately. Reading and deleting their own data still works (GDPR). The app can't read or change `banned/`. |
| **Size limits** | `firestore.rules` | Rows: max 60 fields, id max 64 characters, only the known tables. Profile: max 300 fields. Public profile: only the known fields, name ≤ 100 characters, ≤ 30 courses, photo ≤ 200 KB. Shared course name ≤ 200 characters. |
| **Rate limits on shared areas** | `firestore.rules` (`ticket()`, `limits/{uid}`), `firebase.ts` (`withTicket`) | Creating a share code or a study room: max once per 10 s. Friend notes: once per 2 s. Smart-planner samples: once a minute. The database enforces it, so a script can't flood these areas. Deleting the stamp to skip the wait isn't possible. |
| **Planner weights** | `firestore.rules` | Only with a rate-limit stamp, so the shared learning can't be spammed. |
| **App Check** | `firebase.ts`, `env.ts` | Invisible reCAPTCHA Enterprise proves requests come from your website, also on sign-in. **Off until you set `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`.** |
| **`/api/ics` locked** | `src/app/api/ics/route.ts`, `src/lib/server/guard.ts` | Only signed-in users (the login token is checked with Google's keys), max 60 calendar fetches an hour per person. Before: anyone on the internet could use it. |
| **Passwords** | `LoginForm.tsx` | New accounts: at least 8 characters with a letter and a number. Existing passwords keep working. |
| **Rules tests** | `tests/rules.test.mjs`, `npm run test:rules` | 15 tests (own data, other users, ban, rate limits, public profile limits, a 450-row save). All pass. Needs Java 25. |
| **Rules from the command line** | `package.json` (`npm run deploy:rules`) | So the live rules always match the repo. |

**Does any of this slow the app down?** No noticeable difference. The ban check costs 1 extra read per save batch (saves are bundled, so roughly +20 to 50 reads per user per day). App Check adds one small invisible check when the page opens.

## 2. Fewer reads and writes

| What | Where | Effect |
|---|---|---|
| **Smarter full sync** | `firebase.ts` (`verifyCounts`) | Every 3 days the app now asks only *how many* rows each table has (about 24 reads in total) and downloads a table again only if the count differs. Everything is downloaded once a month (was every 3 days). Roughly halves daily reads. |
| **Old sessions packed** | `src/lib/compactSessions.ts`, `data.tsx` | Once a week, focus sessions older than 3 months on the same day, course, chapter and hour are merged into one (minutes added up, rating averaged). All stats stay the same; only the session count in months long past goes down. |
| **Public profile throttled** | `data.tsx` | Minutes and chapter counts go to friends at most every 2 minutes. Starting/stopping the timer and room invites still go out instantly. |
| **Pictures out of the database** | see section 3 | Pictures were re-downloaded on every full sync and the avatar was re-sent to every friend on every profile change. |

Tombstones (the "this was deleted" markers) are still cleaned up by the monthly full download; no Firestore TTL policy needed.

## 3. Pictures in Cloudflare R2

- `src/app/api/images/route.ts`: upload (signed-in only, 30 an hour / 100 a day, JPEG/PNG/WebP/GIF only, max 1 MB, checked by looking at the file itself), delete one, delete all.
- Files are stored as `u/<user id>/<random>.jpg`. Nobody can delete or overwrite someone else's pictures.
- `src/lib/imageStore.ts`: the app still shrinks pictures in the browser, then uploads them and keeps only the address.
- **Replace = old one deleted** (avatar, image widget, slideshow photo). **Account deletion deletes all pictures** (after you confirm your password, before the data).
- **Old pictures move automatically**: the first time someone opens the app after R2 is set up, their existing pictures are uploaded and the database copies replaced.
- **Weekly clean-up** (GitHub Action, Sundays): deletes pictures nothing points to anymore (for example from a deleted widget), if older than a day.
- Course and context icons (96 px, tiny) stay in the database.
- **Until you set the R2 variables, everything keeps working the old way.**

## 4. Stats and admin (no admin page on the website)

- `scripts/admin.mjs` runs on your computer: `stats`, `find <email>`, `ban <email>`, `unban <email>`, `bans`.
- **Daily stats in Firestore**: a GitHub Action (`.github/workflows/admin-jobs.yml`) writes `stats/<date>` every night: accounts, active in 1/7/30 days, sign-ups in 1/7/30 days, 7- and 30-day retention. You see it in Firebase console → Firestore → `stats`. The app can't read it.
- Ban without the script: Firestore → create document `banned/<user id>` (any field), and Authentication → Users → disable.

## 5. Front page, search engines and sharing

- **Front page on the main address**: signed-out visitors of `/` see the landing page (hero, feature tabs with fresh screenshots, FAQ, "about me" with your name and coffee link, footer); signed-in people get their dashboard there like before. The same page is also at `/home` as a fully static copy that search engines can read without running the app, and it points Google to `/` as the main address.
- **Link previews** (`src/app/opengraph-image.png`): WhatsApp, Instagram, Discord etc. show a card with the logo and a screenshot.
- **`/sitemap.xml`, `/robots.txt`**, page titles and descriptions for Google.
- **Site name for Google**: `og:site_name` and WebSite structured data say "studydough", so search results show that above the link instead of "Vercel". Google picks it up on its next crawl (Search Console → URL inspection → Request indexing speeds it up).
- **Invite links**: `/f/<code>` adds a friend, `/r/<code>` joins a study room, `/c/<code>` opens the course import with the code filled in. "Copy invite link" buttons on the Friends page, the study room card and a course's Share button. Not signed in yet? After signing in you come back to the link.
- **Site address** on the week recap image (bottom right), in the copied recap text, and at the bottom of the exam plan PDF ("Made with studydough · address").

## 6. Trust and legal

- **`/terms`**: terms of use (age 13+, fair use, what happens on abuse, no guarantees, Belgian law, 30 days notice if it ever stops).
- **Privacy policy** updated: reCAPTCHA/App Check, Cloudflare R2 for pictures, Vercel Web Analytics (cookieless), rate limits, EU storage, age 13.
- **Sign-up** checkbox: "I'm 13 or older and agree to the terms of use and the privacy policy".
- **Notice** for existing users to read the terms and updated policy (once).
- **`/changelog`** ("What's new"), linked from the footer and the account menu.
- **Account menu**: Send feedback (once you set the form link), What's new, Buy me a coffee, Privacy policy, Terms of use.
- Name **Jolan Martens** and your Buy Me a Coffee link are the defaults in `src/lib/site.ts`.

## 7. Other

- Merged `main` into `preview` first (preview was missing the Dutch translation and Christmas fixes).
- `AGENTS.md`: rules for reads/writes, security, privacy and hosting that an AI (or you) should follow when changing code.
- `.env.example`: all new variables explained.
- Dutch translations for all new texts in the app (the public pages are in English).

---

# Your checklist

### Now (before merging to main)

1. **Blaze plan**: Firebase console → Upgrade → Blaze. Then Google Cloud console → Billing → Budgets & alerts → budget of €5 a month with alerts at 50%, 90%, 100%, 200%.
2. **Test the preview deployment** (Vercel gives a `preview` address): sign in, share a course, create a room, add a friend with a link. With the old rules these still work (the app falls back).

### When you merge `preview` into `main`

3. **Deploy the rules right after**:
   ```bash
   npx firebase login
   npx firebase use --add          # pick your project
   npm run deploy:rules
   ```

### Pictures (Cloudflare R2)

4. Cloudflare dashboard → R2 → **Create bucket**, location: **European Union (jurisdiction)**.
5. Bucket → Settings → **Public access**: turn on the r2.dev address (or later a custom domain like `images.studydough.be`).
6. R2 → **Manage API tokens** → create a token with **Object Read & Write** for **only this bucket**.
7. In Vercel → Settings → Environment Variables (Production and Preview):
   - `NEXT_PUBLIC_IMAGE_BASE_URL` = the public address from step 5 (no trailing slash)
   - `R2_ENDPOINT` = `https://<account id>.eu.r2.cloudflarestorage.com`
   - `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`
   Then redeploy.

### App Check (reCAPTCHA)

8. Google Cloud console (same project) → Security → **reCAPTCHA** → create a **Website** key; add your domains (`…vercel.app`, later `studydough.be`, and `localhost`).
9. Firebase console → **App Check** → your web app → reCAPTCHA Enterprise → paste the key.
10. Vercel: `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` = the key, redeploy.
11. Wait a week, check App Check → **Metrics**. When nearly all requests are "verified", click **Enforce** for Cloud Firestore and Authentication.

### Firebase settings

12. Authentication → Settings → **Password policy**: minimum length 8, require a numeric character, enforcement "Require".
13. Authentication → Settings → User actions → **Email enumeration protection**: on.
14. Google Cloud console → Firestore → your database → **Point-in-time recovery**: on; **Backups**: weekly schedule. (Costs cents.)

### Stats and clean-up (GitHub Action)

15. Firebase console → Project settings → Service accounts → **Generate new private key**. Keep the file outside the repo.
16. GitHub → repo → Settings → Secrets and variables → Actions → new secrets:
    - `FIREBASE_SERVICE_ACCOUNT` = the whole contents of that JSON file
    - for the picture clean-up: `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `IMAGE_BASE_URL`
17. It runs every night once it's on `main`. Try it now: Actions → Admin jobs → Run workflow.
18. On your computer: `GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json npm run admin -- stats`.

### Other environment variables (Vercel)

- `NEXT_PUBLIC_PRIVACY_CONTACT` = your support email (shown on the privacy policy, terms and footer).
- `NEXT_PUBLIC_FEEDBACK_URL` = your Google Form, when you have it.
- `NEXT_PUBLIC_SITE_URL` = `https://studydough.be` once you have the domain (until then the Vercel address is used).
- Optional: `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (free Upstash Redis) make the `/api` rate limits shared between all server instances.

### Domain and Google

19. Buy `studydough.be`, add it in Vercel → Domains, and in Firebase → Authentication → Settings → **Authorized domains**.
20. **Google Search Console**: add the site, submit `https://<your address>/sitemap.xml`.
21. Vercel → Deployment Protection: keep **Standard Protection** (previews only for you, the main site public).
