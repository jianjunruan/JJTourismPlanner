# JJTourismPlanner — notes for Claude

## Version number: raise it with every change (required)

The site version lives in `site/js/config.js` (`version: "X.Y.Z"`) and shows at the bottom of every page as
"JJ 旅游计划 vX.Y.Z". The owner wants it raised by one step **for every change**, without being asked:

- 1.2.0 → 1.2.1 → … → 1.2.9 → **1.3.0** → … → 1.9.9 → **2.0.0** (each digit after the first runs 0–9 and
  rolls over into the one before it).
- One change = one step: bump once per pull request, not once per commit. If more commits are added to a PR
  that is still open and was already bumped, don't bump again.
- How: run `node scripts/bump-version.mjs` before committing (`--check` only prints current → next). It updates
  `site/js/config.js` and sets `?v=X.Y.Z` on every local `.js` / `.css` / icon link in `site/*.html`, so phones
  load the new files instead of cached ones. Don't hand-edit `?v=` values.
- The "Version bumped" check (`.github/workflows/version-check.yml`) fails a PR that changes `site/` without
  raising the version.
- Say the new version in the PR description and in the reply to the owner (e.g. "版本 1.2.0 → 1.2.1").

## Other things to know

- The live site is the static `site/` folder on GitHub Pages (published from the branch root, whose
  `index.html` redirects to `site/`) plus Supabase. No build step.
- Database changes go in `supabase/schema.sql`, which the owner re-runs in the Supabase SQL Editor; it must stay
  safe to re-run on the existing database. Tell the owner when a change needs it.
- All interface text goes in `site/js/i18n.js` in both Chinese (default) and English; the owner writes in Chinese.
- The owner merges PRs into `master`; the site updates a minute or two later.
