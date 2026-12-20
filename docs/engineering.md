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

### Why did the web list show blank rows?

On web, the Markets title sometimes froze during a scroll and caught up after it stopped. The list also ran out of rendered rows. A larger buffer delayed the gaps, but the title still lagged.

I traced both symptoms to scroll events. Legend List 3.10.0 passed `scrollEventThrottle={0}` to its inner scroll view. React Native Web suppresses intermediate events at zero, even though the outer list requested 16 ms. The list’s [scroll renderer](../apps/client/src/features/markets/sections/stock-list.tsx) forwards the list’s props to `Animated.ScrollView` and sets the inner throttle to 1 ms on web and 16 ms on native.

| Web configuration | Peak mounted rows | JS heap after scroll | p95 frame interval | Samples with gaps / 170 |
| --- | ---: | ---: | ---: | ---: |
| Before, 250 px | 19 | 16.25 MiB | 17.4 ms | 81 |
| Before, 450 px | 25 | 16.72 MiB | 17.6 ms | 58 |
| Before, 750 px | 33 | 17.33 MiB | 17.4 ms | 46 |
| Before, all rows mounted | 100 | 22.20 MiB | 17.6 ms | 0 |
| **Fixed, 450 px** | **25** | **17.75 MiB** | **19.2 ms** | **0** |

I kept the six-row buffer (450 px). With the fix, all 510 samples across three runs had full coverage within a 2 px tolerance. The p95 interval rose by 1.6 ms as the list resumed work during scrolling. Frame timing alone would have missed the bug.

**Method.** Each row shows medians of three runs in headless Chrome 159 on macOS 26.1 (Apple silicon), using a 390 × 844 Expo production web export. I preloaded 100 simulated stocks and held prices steady to isolate scrolling. After warm-up, I scrolled forward and back at 20, 150 and 450 px per animation frame. Each sample checked for more than 2 px of uncovered space in the stock area below the expanded header. Frame intervals use `requestAnimationFrame`. Heap figures measure retained JavaScript memory after garbage collection, excluding other browser memory. The [run data](web-scroll-runs.csv) separates the baseline, temporary throttle experiment and shipped renderer.

Fast wheel jumps exposed a separate issue in Chrome. The browser could show a blank area even with every row mounted. For unmodified, mostly vertical wheel events of at least 150 pixels, the web list applies the scroll immediately and cancels the default action only if the list moved. This adds a non-passive listener, so a busy JavaScript thread can delay scrolling. Touch scrolling and native apps use their usual paths. The coverage measurements above check row positions and can miss a frame the browser hasn’t painted.

### Search and tab changes

On native, the scroll-linked title runs on the UI thread via Reanimated. Press handling and focus still involve JavaScript. [Search](../apps/client/src/features/markets/sections/market-search.tsx) starts expanding on touch-down and focuses on a confirmed press. Keeping the All viewport mounted costs memory but preserves its position.

In a separate development run on the same simulator with 100 stocks and two saved, the median longest JS frame gap on return to All fell from 62 to 17 ms over three trials per version. React Profiler measured 75 to 4 ms of cumulative render time in the first 450 ms. Search went from 101 to 34 ms between the first animation sample and halfway open. That last measure excludes keyboard readiness.

### Which part of the screen listens to prices?

All and Watchlist share the search, title and switch, so they live on one route. Each has its own component: [AllStocks](../apps/client/src/features/markets/sections/all-stocks.tsx) and [WatchlistStocks](../apps/client/src/features/markets/sections/watchlist-stocks.tsx) both stay mounted to keep their scroll positions.

The Markets screen used to read the saved stocks’ live prices and pass them down. Every price update on Watchlist therefore re-rendered the header, the switch and the list container. Now only the rows and the summary subscribe to prices. The list subscribes to its symbols, which a price change leaves alone.

| Watchlist open for 60 seconds | Before | After |
| --- | ---: | ---: |
| Screen, header, switch and list renders, each | 60 | 0 |
| Summary renders | 60 | 60 |
| Row renders | 515 | 515 |
| React render time | 2,055 ms | 1,607 ms |

Figures are medians of [three runs per version](watchlist-render-runs.csv) with ten saved stocks, using React Profiler in a development build (Expo Go, iPhone 17 Pro simulator, iOS 26.2). Render time fell 22%, or about 7 ms per second. Switching tabs took about as long as before. I excluded and replaced one run because the tab changed partway through.

### Why was a hidden screen still working?

Opening a stock keeps Markets mounted behind it, so going back is instant and the list keeps its place. Its rows were still following prices, which cost more than the stock screen itself. [Price subscriptions](../apps/client/src/shared/hooks/use-market.ts) now pause on a covered screen and read the latest quote on return. The period buttons are memoized, so scrubbing the chart no longer redraws them.

| React render time | Before | After |
| --- | ---: | ---: |
| Stock open for 60 seconds, both screens | 1,271 ms | 531 ms |
| of which the hidden list | 895 ms | 0 ms |
| Chart scrub, 120 steps | 508 ms | 347 ms |
| First 2.5 seconds after going back | 34 ms | 56 ms |

These are medians of [three runs per version](detail-render-runs.csv) in the same setup as the tab measurements. The detail screen’s own time rose from 364 to 531 ms with the same number of renders. I haven’t established why. Going back costs slightly more because the rows catch up together.

### How do swipes and scrolling share a touch?

You can swipe between All and Watchlist from anywhere in the list. The pages, switch and header follow [one value](../apps/client/src/features/markets/hooks/use-tab-swipe.ts) on the UI thread. React hears about it once, when you land on the other tab.

- **Swiping never opens a stock by accident.** After 12 points of sideways movement the row’s press is cancelled. A mostly vertical drag stays a scroll.
- **You can swipe while the list is still gliding.** iOS gives that touch to the scroll view, so the two gestures recognize together and scrolling locks once the swipe wins.
- **The first swipe shows real rows.** Watchlist renders after All, at low priority. The [page off screen](../apps/client/src/features/markets/sections/tab-page.tsx) pauses its prices and chart requests.
- **Content that fits stays still**, so a short Watchlist no longer collapses the header.
- **You can go back from the middle of a stock.** The chart keeps horizontal drags for scrubbing, except a strip on its left edge.

| Medians | Before | After |
| --- | ---: | ---: |
| Watchlist open for 20 seconds, React time | 468 ms | 350 ms |
| Eight tab taps, React time | 311 ms | 522 ms |
| Eight tab taps, late UI frames | 7 | 3 |
| Long scroll, late UI frames | 2.6% | 3.2% |

I alternated versions for three runs each, and five each for the long scroll, in Expo Go’s development build on an iPhone 17 Pro simulator (iOS 26.2) with ten saved stocks. A late frame took over 25 ms. Tab taps cost more React time because both pages catch up. The scroll ranges overlap (2.1–3.7% and 2.8–5.5%), so I can’t rule out a small cost. I also scripted the gestures on iOS 18.4 and 26.2 simulators.

**Android:** I haven’t tested these gestures there. Going back from mid-screen would need native code, because `react-native-screens` offers it on iOS only. In two earlier projects I patched its Android stack to do this, about 500 lines each. That requires a custom build, so I left it out to keep the project running in Expo Go.

### Post-submission follow-up · Search with partial data

Typing `Apple AAPL` used to show Apple briefly, then lose it when the server answered. The client searched name first and the API searched ticker first. The [client](../apps/client/src/shared/data/search.ts) and [Go API](../apps/api/internal/market/snapshot.go) now require every word to match somewhere in the ticker or company name, in either order.

The **All** tab searches loaded names and tickers immediately and queries the full catalog after 180 ms of inactivity. A disconnected price feed alone doesn’t block HTTP. If HTTP fails, the list labels saved matches, keeps them pageable and preserves your place through a failed retry. Watchlist search stays local.

I tried restricting search to the first 250 loaded stocks. That missed matches in 13 of 16 test queries with 10,000 stocks. Instead, the client normalizes names and tickers when they change and returns 25 **matches** at a time. A rare query can still scan every loaded name. Offline discovery across the entire catalog would require keeping a complete directory on the device.

| 10,000 loaded stocks | Mean of per-run response p95 | JS allocated per run | Mean of per-run UI interval p95 |
| --- | ---: | ---: | ---: |
| Original search, 2 runs | 49.0 ms | 329.4 MiB | 39.2 ms |
| Updated search, 4 runs | 27.6 ms | 149.6 MiB | 39.0 ms |

Each [run](search-runs.csv) used 60 scripted edits about 82 ms apart, with scrolling and three quotes updating each second on an iPhone 17 Pro simulator (iOS 26.2, release Hermes). Response spans the search handler through the first JS frame after list layout. Keyboard input and pixel presentation are outside that interval. Allocations include temporary objects. Scroll timing varied, and the UI intervals showed no clear improvement.

## What survives a restart?

| Data | Policy |
| --- | --- |
| Quotes | Zustand serves current values. A snapshot keeps the first 250 catalog rows reached, plus saved stocks. During a session, visited quotes can exceed that limit. |
| Charts | TanStack Query releases inactive queries after 60 seconds. The [disk cache](../apps/client/src/shared/data/historyCache.ts) evicts the oldest writes above 10 MiB of serialized chart data. Up to 25 distinct chart writes can wait. |
| Watchlist | The [ledger](../apps/client/src/shared/data/watchlist.ts) persists membership and pending intent together. The anonymous token lives in SecureStore on native and IndexedDB on web. |

SQLite on native and IndexedDB on web store these records by key. Visible quotes update in memory without a disk query per tick. The chart budget excludes database overhead, quotes and watchlist data. An unseen stock or period may need a connection.

I considered MMKV for preferences, persisted TanStack mutations for retries, and PowerSync or Electric for replication. One installation writes a single kind of change. Keeping the desired membership and its revision together lets repeated taps collapse into one request. A sync service would add deployment and reconciliation work. This was a scope decision. I did not benchmark those stores. Shared accounts or several writable collections would change the trade-off.

I tested an API outage in Chrome with the frontend still reachable. After a reload, Apple’s cached year chart appeared. A stock saved and then removed offline stayed removed, and only the removal reached the server on reconnect. Force-quitting the native app and starting the web app fully offline are untested.

## From a seed to a moving price

I used [100 company names and tickers](../apps/api/internal/market/catalog.csv) with synthetic starting prices. Daily records alone could not supply intraday movement, and I wanted a reproducible dataset I could redistribute. No external price feed is required.

1. The [Go simulator](../apps/api/internal/market/simulator.go) uses seed 42, a shared market movement, group movements and symbol-specific variation. Groups are synthetic. Quotes and history use the same path and integer cents. The market runs in real time and never closes, so prices move whenever you open the app. Each day ends at 4 pm in New York, including weekends.
2. HTTP supplies pages and historical ranges. One [WebSocket](../apps/client/src/shared/data/stream.ts) carries replacement subscriptions for up to 250 symbols, prioritizing detail and visible rows. A scroll can change the subscription without opening another connection. Sequence checks prevent late responses from moving prices backwards.
3. On reconnect the client asks for current prices and refreshes history. The user sees the latest value without watching every missed tick. Watchlist changes travel over HTTP. Revisions protect newer choices against late acknowledgements. A permanent rejection restores the confirmed state.
4. The archive needs completed bars in order. [Durable Streams](../apps/api/internal/postgres/stream.go) lets the consumer resume at a saved offset. PostgreSQL commits bars and the checkpoint together. Prices and charts keep working if the archive is down. It keeps 14 days of five-minute closes and 13 months of daily closes.

[main.go](../apps/api/main.go) wires one process. The [market](../apps/api/internal/market) and [watchlist](../apps/api/internal/watchlist) packages use the Go standard library. HTTP and PostgreSQL handle transport and persistence. The local stream server and credentials are for development. There is no cross-device account recovery or multi-instance coordination.
