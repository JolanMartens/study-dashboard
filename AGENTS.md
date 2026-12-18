<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules (read before changing code)

studydough runs on Firebase (Auth + Firestore, Blaze plan with the free quota) and is hosted on Vercel Hobby.
Every Firestore read and write counts, and anyone can call Firestore directly with the public config, so:

### Reads and writes

- Never add a query that loads a whole collection on page load. Use the data already in memory from
  `src/lib/data.tsx` (`useData()`); it's loaded once and kept in sync.
- All row writes go through `insert` / `update` / `remove` in `data.tsx`, which bundles them (`saveQueue.ts`).
  Don't call Firestore directly from components.
- Every row write must carry `_u: serverTimestamp()` (the backend does this) so incremental sync sees it.
  Deletes become `_del` tombstones; never hard-delete a row from the client.
- A query costs at least 1 read even if nothing comes back. Avoid polling; prefer one listener on one document.
- Listeners (`onSnapshot`) must pause while the tab is hidden (see `friendWatch` in `firebase.ts`). A listener
  that's disconnected for more than 30 minutes costs a full re-read when it reconnects.
- Never `onSnapshot` a collection that other users write to. Listen to single documents only.
- Don't write on a timer faster than every 2 minutes (room heartbeats, public profile). Write only when
  something actually changed.
- Pictures don't belong in Firestore documents. Store them in object storage and keep the URL.

### Security

- Any new collection or field needs a matching rule in `firestore.rules`, with: who may write, which keys are
  allowed (`keys().hasOnly([...])`), size limits on strings and lists, and `notBanned()` on writes.
- Shared areas that other users can read (like `shared/`, `rooms/`, `friend_requests/`) must be rate limited
  with a `limits/{uid}` stamp (`ticket()` in the rules, `withTicket` in `firebase.ts`).
- Add a test to `tests/rules.test.mjs` for every rule change and run `npm run test:rules` (needs Java 25).
- Deploy rules with `npm run deploy:rules`, never by hand in the console, so the live rules match the repo.
- Server routes under `src/app/api/` must call `requireUser()` and `rateLimit()` from `src/lib/server/guard.ts`.
- Never put secrets in `NEXT_PUBLIC_*` variables; those end up in the browser.
- No admin pages in the website. Admin work happens with `scripts/admin.mjs` on the owner's computer.

### Privacy

- Anything new that stores personal data or sends it to a new service must be added to
  `src/app/privacypolicy/page.tsx`. If it's a big change, bump `POLICY_UPDATED` in `AppShell.tsx` so people
  see the notice again.
- Account deletion (`deleteAccount` in `firebase.ts`) must remove everything new you store, including files.

### Hosting

- Avoid Vercel-only features (Edge Config, Vercel KV/Blob, `@vercel/*` server APIs) in new code, so the site can
  move to another host (Cloudflare Workers, Firebase App Hosting) later.

### Text

- All visible text goes through `t()` (English is the key), with the Dutch translation added to
  `src/lib/locales/nl.ts`.
