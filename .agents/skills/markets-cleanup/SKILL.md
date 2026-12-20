---
name: markets-cleanup
description: Simplify a Markets change by finding duplication, dead code and abstractions that don't earn their place, without changing behaviour.
---

Read the whole diff first, including new files. For each area, note the requirement it serves, who calls it and what could break. Fewer lines alone don't prove an improvement.

1. **Reuse before adding.** Search `shared` and the installed packages for the same behaviour under another name. Merge two versions only when their ordering, error handling and lifecycle match.
2. **Extract with a reason.** Share a control when both screens need the same behaviour. Keep single-use logic inline. Shared UI takes its colours, type, spacing and motion from the design tokens.
3. **Remove what's unused.** Check every caller, route and test before deleting an export. Drop wrappers that only forward arguments, old fallbacks and temporary measurement code.
4. **Keep safeguards that look redundant.** Quote sequence checks, watchlist revisions and reconnect timers cover different failures. Name the failure before removing one.
5. **Check what readers already have.** Saved ledgers, cached charts and the API must keep working with the new code. A changed field needs matching Go and TypeScript tests.

Finish with `pnpm check` and the market-check skill. Report what was removed, why the larger additions remain and anything left unverified.
