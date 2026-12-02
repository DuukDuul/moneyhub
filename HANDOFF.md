# HANDOFF

## Done
- Task 1: git, agents, rules and approved spec.
- Task 2: scaffold, src/core, src/data, one-time Excel converter (scripts/). money-reviewer PASS, 87 tests, real data matches private/acceptance.md, backup/restore round trip identical.
- Task 3: six screens + balance form/history (src/ui, hash routes), from the approved mockup docs/mockup/index.html. money-reviewer PASS, 115 tests, typecheck and build pass. Browser-checked at 375x667 and 390x844, light and dark: no overflow, no console errors. private backup restored through Settings and matches private/acceptance.md.

- Task 4: PWA. Manifest + iOS tags + M icons (scripts/make-icons.ts), hand-written SW (src/pwa/sw.template.js, list/version built by scripts/sw-plugin.ts), "New version / Update" banner (applies only on tap), GitHub Actions deploy (.github/workflows/deploy.yml: typecheck, test, build, deploy). money-reviewer PASS, 124 tests. Headless Chrome under /moneyhub/: offline reload renders all screens, banner appears and Update reloads once. Public repo DuukDuul/moneyhub created and pushed with user OK; Pages (source: Actions) live at https://duukduul.github.io/moneyhub/, first run succeeded.

- Task 5: iOS-style restyle from approved mockup docs/mockup/task5.html (user picked app icon A "Rising line" + Teal accent #0A8FA8 light / #40C8E0 dark). Shared SVG icon set (src/ui/icons.tsx), page slide + press + dialog pop (reduced-motion aware), new PNG icons, theme-color Teal. src/core and src/data untouched. money-reviewer PASS, 124 tests. Browser-checked 390x844 and 375x667, light/dark: no overflow, no console errors; restore, save/delete balance, dialogs work. Committed locally, NOT pushed.

## Next: Task 6 - push Task 5 (ask first) + real iPhone check
- Ask the user before pushing (push to main deploys the live site).
- iPhone results so far: balance and Cost settings work. Install / offline / Back up / Restore: not reported yet; ask again.
- After push: check on iPhone the new icon (may need delete + re-add to home screen), slide animation, safe areas, dialogs during slide.
- Fix anything that fails; still unverified on iPhone: Safari IndexedDB persistence, share sheet, status bar.

## Then
- Later modules (spec "Later"), one per task.

## Notes
- User decision: no Excel import in the app. private/moneyhub-backup.json (git-ignored, converted with today = 2026-12-01) is restored once in the app.
- Converter: `npm run convert -- <xlsx> private/<name>backup.json [--today YYYY-MM-DD]`; never overwrites. Node >= 22.18.
- After saving a backup file successfully, the UI must call setLastBackup. Pass today from the local calendar date.
- IndexedDB works in desktop Chromium (dev server); not yet tested in Safari/iPhone.
- SW registers only in production builds; test offline with .claude/launch.json "preview" (port 4173). The in-app browser pane bypasses the SW for scripts/CSS when offline (blank page): use headless Chrome over CDP instead.
- UI decisions: quick amounts add (+1,000/+5,000/+10,000); balance history editable and deletable; settings save on change; confirm pre-fills today; balance form pre-fills latest; download fallback sets Last backup when the download starts.
- Dev server: .claude/launch.json "dev" (port 5173). Restore test: fetch /@fs/<abs path>/private/moneyhub-backup.json into the file input.
