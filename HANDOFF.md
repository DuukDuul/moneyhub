# HANDOFF

## Done
- Task 1: git, agents, rules and approved spec.
- Task 2: scaffold, src/core, src/data, one-time Excel converter (scripts/). money-reviewer PASS, 87 tests, real data matches private/acceptance.md, backup/restore round trip identical.

## Next: Task 3 - six screens (spec section 3), light and dark, no overflow on iPhone
- Build on src/core and src/data; src/app.tsx is only a placeholder.
- The earlier mockup is lost (new sessions cannot see it). First make a new mockup from spec section 3, save it in docs/mockup/ (made-up numbers only), get the user's approval, then build.
- Done when: all six screens plus balance form/history work against real storage; typecheck, tests, build pass; money-reviewer PASS; checked in the browser at iPhone size in light and dark; private/moneyhub-backup.json restores through Settings and matches private/acceptance.md; committed locally.

## Then
- Task 4: offline, GitHub Pages (ask before creating the repo or pushing), install on a real iPhone

## Notes
- User decision: no Excel import in the app. private/moneyhub-backup.json (git-ignored, converted with today = 2026-12-01) is restored once in the app.
- Converter: `npm run convert -- <xlsx> private/<name>backup.json [--today YYYY-MM-DD]`; never overwrites. Node >= 22.18.
- After saving a backup file successfully, the UI must call setLastBackup. Pass today from the local calendar date.
- IndexedDB tested only with fake-indexeddb so far, not in a real browser or Safari.
