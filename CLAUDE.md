# MoneyHub

Personal finance PWA for iPhone. v1 = hub menu + Investment. Requirements: docs/spec.md. Status and next task: HANDOFF.md.

## Rules
- Stack: Vite, TypeScript, Preact, IndexedDB, Vitest. No backend. UI text in English.
- Agents: `money-coder` writes all code, then `money-reviewer` checks; FAIL goes back to the coder.
- Commit locally once tests and reviewer pass. Never push or publish without asking the user first.
- The repo will be public: no real financial figures, names or emails in any tracked file or commit message. Real acceptance numbers: private/acceptance.md (git-ignored; main session checks them locally).
- Never modify the source .xlsx. Keep the repo-local git email (noreply).
- The user doesn't code: report in plain Thai what it means for them.
- Task done: follow the global rule (update HANDOFF.md, new session, paste-ready prompt).
