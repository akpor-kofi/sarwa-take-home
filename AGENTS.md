# Working on Markets

- Keep the two routes and shared light/dark design. Check the approved design locally when available. Keep attachments, private market data and credentials out of version control.
- Use integer cents and exchange timestamps on the wire. Changes to data contracts need matching Go and TypeScript tests. Do not introduce additional services for UI state.
- Run `pnpm check` after changes. Use the market-check skill for changes to quotes, watchlists or UI. Use rn-profiling for performance work and markets-cleanup for refactors. Report the device, build and conditions for measurements. Never infer device performance from web.
