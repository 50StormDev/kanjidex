# MakiDex — KanjiDex

MakiDex is a personal Japanese-study app. This repository currently contains an early, offline-first P0 prototype built with React, TypeScript, and Vite.

## Run locally

```sh
cd app
npm install
npm run dev
```

The app uses IndexedDB for review history and session progress. A service worker caches the app shell and built assets after the first visit. For a production build and local preview:

```sh
cd app
npm test
npm run lint
npm run build
npm run preview
```

## Current scope

- Today review queue, due items before new items, separate meaning and contextual-reading practice, and a maximum of 10 new kanji per Asia/Tokyo calendar day.
- Local review events, interval scheduling, and a pausable/resumable session.
- Search by glyph, meaning, word, or reading; pilot mastery filters and textual states.
- PWA manifest and static app-shell caching; no network account or synchronization.
- Seed validation for stable IDs, duplicate glyphs, Unicode NFC, and required word fields.

`app/data/seed-manifest.json` records that the included eight entries are a demonstration pilot. This is **not** the complete 2,136-character jōyō catalog, does not claim JLPT levels, and has no verified source/license manifest. Validate source URLs, versions, licenses, attribution, and coverage before importing any complete dataset. Do not treat the pilot as study-plan coverage.

## Not implemented yet

The diagnostic, full licensed content pipeline, word/sentence curation, grammar and listening practice, immersion import, Pencil/drawing, PDF export, account roles, sync, N3 dashboard, and mock-exam tracking remain future work. The displayed mastery states are based only on the pilot review events; they do not imply JLPT proficiency.

## Quality checks

`npm test` uses Node's built-in test runner for scheduler, Tokyo-date, queue, review-idempotency, and pilot-seed validation checks. No company or personal study text is stored or sent to a server.
