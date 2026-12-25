# Comeback Tracker

A phone-first training dashboard: nutrition, gym, swimming, running and body progress.

The app contains **no data**. On first open it asks for a GitHub repo (`owner/repo`) and a
fine-grained token (read-only to look, read and write to log). It reads JSON files from that repo's `data/` folder straight from the
GitHub API. The token stays in the browser's local storage on that device.

Expected files: `data/targets.json`, `schedule.json`, `body.json`, `gym.json`, `swim.json`, `run.json`
and `data/food/YYYY-MM-DD.json` (one per day). See `src/lib/types.ts` for their shapes.

`swimming/plan.md` is optional: day-by-day swim sessions are read from the tables under its "Week N" headings.

**Logging.** Swims, gym sessions, runs and a 1 to 10 effort can be logged in the app. Each save is one commit that
updates `data/<sport>.json` and appends to `<folder>/log.md`. Entries wait on the phone when there is no signal, and
an id on every entry stops doubles (`src/lib/entries.ts`).

**Strava.** The browser talks to Strava's API directly. Each user makes their own Strava API app and types the client
id and secret in on the phone, where they stay (`src/lib/strava.ts`).

## Develop

```sh
npm install
npm run dev
```

On Windows machines where Smart App Control blocks native Node add-ons, set `NAPI_RS_FORCE_WASI=1`
before `npm run dev` / `npm run build` to use the WebAssembly builds.

## Check it

`tools/` drives the app in Edge at iPhone 15 size, with data served from a local clone of the data repo.

```sh
node tools/shoot.cjs http://localhost:4173/ <data repo> <output dir> [ISO time]     # screenshots of every screen
node tools/gestures.cjs http://localhost:4173/ <data repo> <output dir>             # swipes, sheets, logging, offline, layout
node tools/icons.cjs public                                                         # redraw the app icon
```

Photos are from Unsplash (Unsplash License). The font is Archivo (SIL Open Font License), bundled in `src/assets`.

Pushing to `main` builds and deploys to GitHub Pages (`.github/workflows/deploy.yml`).
