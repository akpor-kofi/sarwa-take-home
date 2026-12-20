# Markets

A two-screen stock browser built with React Native, Expo and TypeScript. Browse 100 companies, inspect a live chart and see what changed since you saved a stock. **All prices and history are simulated.**

[Open the live app](https://sarwa-markets-production.up.railway.app/) · [Explore the animated design walkthrough](https://akpor-kofi.github.io/sarwa-take-home/) · [Run and test](docs/running.md) · [Engineering notes](docs/engineering.md)

<p>
  <img src="docs/images/markets.png" width="32%" alt="Markets with daily changes and sparklines">
  <img src="docs/images/watchlist.png" width="32%" alt="Watchlist showing price moves since each stock was added">
  <img src="docs/images/scrub.png" width="32%" alt="Inspecting a historical Apple price on the one-year chart in dark mode">
</p>

## Run the app

Use Node 22 LTS (22.14+) and pnpm 11.6. The app connects to the [hosted Railway API](https://api-production-c4bf1c74.up.railway.app/v1/stocks?limit=5) by default. You can try it without Docker, an account or an environment file.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Press **w** for web. For a native build, run `pnpm ios` or `pnpm android` in a second terminal with the corresponding SDK installed.

**Prefer a local backend?** Run `pnpm dev:local` instead of `pnpm dev` with Docker Compose v2 installed. This starts Go, PostgreSQL and Durable Streams, then points Expo at the local API. [Setup, device networking and test commands](docs/running.md).

## What to try

1. **Open Apple and drag across the chart.** Hold through a price change. The date and price stay under your control until you release. Try 1D, 1W, 1M, YTD and 1Y.
2. **Star a few stocks, then swipe left to Watchlist.** There, tap **today** and choose **Since added**. Each percentage and sparkline now starts from when you saved that stock. The strip counts gains, flat prices and losses. It answers “How are the companies I picked doing?” without implying you own shares.
3. **Try offline mode.** After opening a chart, disconnect the device from the internet and change a star. Reconnect to see prices catch up while your last choice sticks. For a [restart test with the local API](docs/running.md#try-it), leave Metro running.

## How I approached the UI

I used Mobbin MCP and patterns from my earlier finance projects to compare stock rows, search and chart gestures. I worked through alternatives in Pencil. The full-width switch gives each list a large tap target. I dropped the up/down count from All because a page of results says little about the wider market.

On scroll, the title shrinks and the switch stays pinned. Search expands into the title’s space. Only changed prices animate, and the chart keeps its full-period colour while you inspect a point. The [walkthrough](https://akpor-kofi.github.io/sarwa-take-home/) covers both themes, loading, empty states, reconnects and retries.

## Under the UI

I compared three lists with 10,000 symbols and chose Legend List. [The measurements and trade-offs](docs/engineering.md) cover scrolling, search responsiveness, offline storage and how Go delivers prices over WebSocket while Durable Streams handles archival replay.

## AI workflow

I used GPT-6.3 Astra in T3 Code for design iterations, implementation and tests. I split the list, chart, data and Go work across agents and made the product decisions as I reviewed the results. Claude Fable 5.2 did one independent static review against the designs and code. It caught issues including invisible connection failures and unchanged stocks counting as losses.

These skills shaped the decisions here:

- **[React Native profiling](.agents/skills/rn-profiling/SKILL.md)** measures before and after each fix. I used it to choose Legend List, trace the blank rows on web, speed up search across 10,000 stocks and stop hidden screens from re-rendering. This is the full skill I use across projects.
- **[UX](.agents/skills/markets-ux/SKILL.md)** and **[motion](.agents/skills/markets-motion/SKILL.md)** are checklists I adapted for the list, watchlist and chart.
- **[Code cleanup](.agents/skills/markets-cleanup/SKILL.md)** is a shorter version of the one I used to review the client before extracting shared controls and design tokens.
- **[Reverse engineering](.agents/skills/reverse-engineer-anything/SKILL.md)** helped early research into how chart scrubbing and the back gesture can coexist. It comes from the open-source [REA project](https://github.com/morluto/rea).
- **[Market check](.agents/skills/market-check/SKILL.md)** covers live, offline and restored states after a change.

The [repository instructions](AGENTS.md) tell agents when to use them.
