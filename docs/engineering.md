# Engineering notes

## Where to start

[Markets](../apps/client/src/features/markets/markets-screen.tsx) owns browsing and the watchlist. [Stock detail](../apps/client/src/features/stock-detail/stock-detail-screen.tsx) owns chart selection. Expo Router connects them. Each feature keeps its sections, styles and tested calculations together. Shared hooks, UI and data access live in [shared](../apps/client/src/shared).

The app follows system appearance. Web keeps a phone-width layout. The first eight logos use the design artwork, the remaining 92 use [bundled images](../apps/client/src/shared/ui/logos/NOTICE.md), and generated symbols use initials.

## Which list kept up with live quotes?

I preloaded 10,000 symbols to isolate scrolling from pagination. Each list used the same 75-point rows, live updates and a scroll of about 21 rows. After four pilot runs, I rotated the order across [nine measured runs](list-runs.csv) on an iPhone 17 Pro simulator running iOS 26.2 in Expo Go with development mode off.

| List | UI frame p95 | JS frame p95 | New mounts | JS allocated |
| --- | ---: | ---: | ---: | ---: |
| FlatList, window size 7 | 35.7 ms | 27.4 ms | 21 | 57.8 MiB |
| FlashList 2.3.3 | 26.8 ms | 29.7 ms | 1 | 62.5 MiB |
| Legend List 3.10.0, recycling | 23.4 ms | 20.5 ms | 0 | 49.8 MiB |

Each cell is the median of three runs. I measured UI intervals with Reanimated frame callbacks and JS intervals with requestAnimationFrame, excluding the first interval. The Hermes allocation counter measures bytes allocated during a run. It cannot tell us retained heap or total app memory.

Legend List had the lowest p95 on both threads here. Even its UI p95 exceeded the 16.7 ms budget for 60 Hz. Tick counts varied, the scroll was short and simulator results cannot predict a physical device’s release performance. Recycling also requires care. I key the animated price by symbol so a reused row never rolls from Apple’s price to Tesla’s.

The [API tests](../apps/api/internal/httpapi/http_test.go) check pagination separately across 400 pages of 25 symbols. To try that dataset, see [running locally](running.md#try-it).

### Search and tab changes

The scroll-linked title runs on the UI thread via Reanimated. Press handling and focus still involve JavaScript. [Search](../apps/client/src/features/markets/sections/market-search.tsx) starts expanding on touch-down and focuses on a confirmed press. Keeping the All viewport mounted costs memory but preserves its position.

In a separate development run on the same simulator with 100 stocks and two saved, the median longest JS frame gap on return to All fell from 62 to 17 ms over three trials per version. React Profiler measured 75 to 4 ms of cumulative render time in the first 450 ms. Search went from 101 to 34 ms between the first animation sample and halfway open. That last measure excludes keyboard readiness.

## What survives a restart?

| Data | Policy |
| --- | --- |
| Quotes | Zustand serves current values. A snapshot keeps the first 250 catalog rows reached, plus saved stocks. During a session, visited quotes can exceed that limit. |
| Charts | TanStack Query releases inactive queries after 60 seconds. The [disk cache](../apps/client/src/shared/data/historyCache.ts) evicts the oldest writes above 10 MiB of serialized chart data. Up to 25 distinct chart writes can wait. |
| Watchlist | The [ledger](../apps/client/src/shared/data/watchlist.ts) persists membership and pending intent together. The anonymous token lives in SecureStore on native and IndexedDB on web. |

SQLite on native and IndexedDB on web store these records by key. Visible quotes update in memory without a disk query per tick. The chart budget excludes database overhead, quotes and watchlist data. An unseen stock or period may need a connection.

I considered MMKV for preferences, persisted TanStack mutations for retries, and PowerSync or Electric for replication. One installation writes a single kind of change. Keeping the desired membership and its revision together lets repeated taps collapse into one request. A sync service would add deployment and reconciliation work. This was a scope decision. I did not benchmark those stores. Shared accounts or several writable collections would change the trade-off.

The [offline browser test](../apps/client/tests/offline.mjs) loads Apple’s year chart, cuts HTTP and WebSocket access to the API and reloads. It checks the cached year, saves offline, reloads again, removes the star and reconnects. Only the removal reaches the server. The test checks the server record and both screens. The frontend stays reachable throughout. This covers an API outage on web, leaving native process termination and fully offline web startup unverified.

## From a seed to a moving price

I used [100 company names and tickers](../apps/api/internal/market/catalog.csv) with synthetic starting prices. Daily records alone could not supply intraday movement, and I wanted a reproducible dataset I could redistribute. No external price feed is required.

1. The [Go simulator](../apps/api/internal/market/simulator.go) uses seed 42, a shared market movement, group movements and symbol-specific variation. Groups are synthetic. A clock starting at 3:30 pm New York time on December 18, 2026 skips closed sessions. Its holiday calendar covers the demo period. Quotes and history use the same path and integer cents.
2. HTTP supplies pages and historical ranges. One [WebSocket](../apps/client/src/shared/data/stream.ts) carries replacement subscriptions for up to 250 symbols, prioritizing detail and visible rows. A scroll can change the subscription without opening another connection. Sequence checks prevent late responses from moving prices backwards.
3. On reconnect the client asks for current prices and refreshes history. The user sees the latest value without watching every missed tick. Watchlist changes travel over HTTP. Revisions protect newer choices against late acknowledgements. A permanent rejection restores the confirmed state.
4. The archive needs completed bars in order. [Durable Streams](../apps/api/internal/postgres/stream.go) lets the consumer resume at a saved offset. PostgreSQL commits bars and the checkpoint together. The simulator can still answer chart requests while the archive catches up. Session-close pruning keeps 14 days of minute bars and 13 months of daily closes.

[main.go](../apps/api/main.go) wires one process. The [market](../apps/api/internal/market) and [watchlist](../apps/api/internal/watchlist) packages use the Go standard library. HTTP and PostgreSQL handle transport and persistence. The local stream server and credentials are for development. There is no cross-device account recovery or multi-instance coordination.
