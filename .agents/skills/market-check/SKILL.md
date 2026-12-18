---
name: market-check
description: Verify a Markets change across live, offline and restored states before handoff.
---

Start with the documented local stack and a fresh client. Use synthetic data only.

1. Compare Markets and detail at 390×844, then 320 wide in light and dark. Inspect long names, prices, selected range, clipped digits, safe areas and touch targets.
2. Change ranges rapidly, scrub through a price update and cancel. Verify the selected date stays pinned and the current quote returns on release.
3. Save an instrument offline, restart the client, reverse the change and reconnect. Verify the final intent on both screens. Check that an older response cannot revert it.
4. Scroll past the first page, open a symbol and return. Disconnect the feed and restore it. Confirm history catches up without replaying stale prices into the headline.
5. Record commands, failing scenarios and any platform left untested. Fix reproducible issues with focused regression tests.
