# HANDOFF

## Done
- Task 1: git, agents, rules and approved spec.
- Task 2: scaffold, src/core, src/data, one-time Excel converter (scripts/). money-reviewer PASS, 87 tests, real data matches private/acceptance.md, backup/restore round trip identical.
- Task 3: six screens + balance form/history (src/ui, hash routes), from the approved mockup docs/mockup/index.html. money-reviewer PASS, 115 tests, typecheck and build pass. Browser-checked at 375x667 and 390x844, light and dark: no overflow, no console errors. private backup restored through Settings and matches private/acceptance.md.

## Next: Task 4 - offline, GitHub Pages, install on a real iPhone
- Ask the user before creating the GitHub repo or pushing anything.
- Check on a real iPhone: Safari IndexedDB, persistent storage, backup via share sheet (Save to Files), restore from Files, safe-area insets.

## Then
- Later modules (spec "Later"), one per task.

## Notes
- User decision: no Excel import in the app. private/moneyhub-backup.json (git-ignored, converted with today = 2026-12-01) is restored once in the app.
- Converter: `npm run convert -- <xlsx> private/<name>backup.json [--today YYYY-MM-DD]`; never overwrites. Node >= 22.18.
- After saving a backup file successfully, the UI must call setLastBackup. Pass today from the local calendar date.
- IndexedDB works in desktop Chromium (dev server); not yet tested in Safari/iPhone.
- UI decisions: quick amounts add (+1,000/+5,000/+10,000); balance history editable and deletable; settings save on change; confirm pre-fills today; balance form pre-fills latest; download fallback sets Last backup when the download starts.
- Dev server: .claude/launch.json "dev" (port 5173). Restore test: fetch /@fs/<abs path>/private/moneyhub-backup.json into the file input.
