# Markets

A two-screen stock browser built with React Native, Expo and TypeScript. Browse 100 companies, inspect a live chart and see what changed since you saved a stock. **All prices and history are simulated.**

[Explore the animated design walkthrough](https://akpor-kofi.github.io/sarwa-take-home/) · [Run and test](docs/running.md) · [Engineering notes](docs/engineering.md)

<p>
  <img src="docs/images/markets.png" width="32%" alt="Markets with daily changes and sparklines">
  <img src="docs/images/watchlist.png" width="32%" alt="Watchlist showing price moves since each stock was added">
  <img src="docs/images/scrub.png" width="32%" alt="Inspecting a historical Apple price on the one-year chart in dark mode">
</p>

## Run locally

Use Node 22 LTS (22.14+), pnpm 11.6 and Docker Compose v2. No market data key or account required.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Press **w** for web. For a native build, run `pnpm ios` or `pnpm android` in a second terminal with the corresponding SDK installed. [Setup, device networking and test commands](docs/running.md).

## What to try

1. **Open Apple and drag across the chart.** Hold through a price change. The date and price stay under your control until you release. Try 1D, 1W, 1M, YTD and 1Y.
2. **Star a few stocks.** In Watchlist, tap **today** and choose **Since added**. Each percentage and sparkline now starts from when you saved that stock. The strip counts gains, flat prices and losses. It answers “How are the companies I picked doing?” without implying you own shares.
3. **Stop the API** with `docker compose stop api`. Reopen a chart you viewed, change a star and reload. Start it with `docker compose start api`. Your last choice should stick as prices catch up.

## How I approached the UI

I used Mobbin MCP and patterns from my earlier finance projects to compare stock rows, search and chart gestures. I worked through alternatives in Pencil. The full-width switch gives each list a large tap target. I dropped the up/down count from All because a page of results says little about the wider market.

On scroll, the title shrinks and the switch stays pinned. Search expands into the title’s space. Only changed prices animate, and the chart keeps its full-period colour while you inspect a point. The [walkthrough](https://akpor-kofi.github.io/sarwa-take-home/) covers both themes, loading, empty states, reconnects and retries.

## Under the UI

I compared three lists with 10,000 symbols and chose Legend List. [The measurements and trade-offs](docs/engineering.md) cover scrolling, search responsiveness, offline storage and how Go delivers prices over WebSocket while Durable Streams handles archival replay.

## AI workflow

I used GPT-6.3 Astra in T3 Code for design iterations, implementation and tests. I split the list, chart, data and Go work across agents and made the product decisions as I reviewed the results. Claude Fable 5.2 did one independent static review against the designs and code. It caught issues including invisible connection failures and unchanged stocks counting as losses.

I adapted my [UX](.agents/skills/markets-ux/SKILL.md) and [motion](.agents/skills/markets-motion/SKILL.md) checklists for this project. The [repository instructions](AGENTS.md) and [verification skill](.agents/skills/market-check/SKILL.md) describe what to check after changes.
