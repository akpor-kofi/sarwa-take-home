# Markets

An Expo stock browser with two screens, Markets and stock detail. The names are familiar, but **all prices and history are synthetic**. No vendor key, brokerage account or private seed file is needed.

## Run locally

Use Node 22 LTS (22.14 or later), pnpm 11.6 and Docker Compose v2. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Compose builds the Go API, starts PostgreSQL 17 and a local Durable Streams reference server, and prepares the database. Expo then starts Metro. Press **w** for web. For a native build, leave Compose running and use `pnpm ios` with Xcode and CocoaPods or `pnpm android` with Android Studio and the Android SDK. Stop the stack with `docker compose down`. Named volumes retain the market clock, history and watchlists.

- The API listens on port 8080. Check `curl -f http://localhost:8080/health/ready`. PostgreSQL is bound to localhost on port 5447.
- The app follows system appearance. Set `EXPO_PUBLIC_THEME=dark` or `light` in `apps/client/.env.local` for a fixed theme. Restart Metro after changes.
- On a phone, use the same network and set `EXPO_PUBLIC_API_URL=http://<computer-lan-ip>:8080` if Expo cannot infer the host. Browser WebSockets accept localhost and 127.0.0.1. For LAN browser access, set the frontend host and port before starting Compose, for example `WEB_ORIGIN=192.168.1.10:8081 pnpm dev`.
- For a quick in-memory run without Docker use `cd apps/api && go run .` with Go 1.27.1 and `pnpm web` from the root in a second terminal. Server state resets on exit. The client cache survives.

## Try it

1. Open Apple, scrub the chart and hold through a quote update. The selection stays fixed until release. Compare 1D, 1W, 1M, YTD and 1Y.
2. Star a stock and return to Markets. Switch to Watchlist, then tap the period in the summary to compare today with the price when you added it.
3. Run `docker compose stop api` with a populated list. Change a star, reopen the app and check the local result. Run `docker compose start api` to reconnect. On web the frontend itself still needs to load from Metro.
4. Search by ticker or company. Scroll past the first 25 instruments. For larger datasets run `MARKET_SIZE=1000 docker compose up -d api` or use 10000. The standard catalog has 100 companies. Additional symbols are generated for stress tests.

## Decisions and limits

- **Delivery.** A single WebSocket accepts replacement symbol subscriptions. HTTP serves paged lists and chart snapshots. Quote updates carry a sequence so slower responses cannot overwrite a newer price. Reconnect refreshes history and current state without animating missed ticks.
- **Simulation.** The holiday calendar is limited to the demo period. The clock starts at 3:30 pm New York time on December 18, 2026 and skips closed sessions. Prices are integer cents. The same deterministic path generates snapshots and historical points. The Go service can answer history requests directly while a separate consumer archives completed bars in Postgres. Durable Streams supplies replay for this consumer, outside the quote path. Postgres prunes minute bars after 14 days and daily closes after 13 months at session close. The file-backed reference server and local credentials are for development only.
- **Local storage.** SQLite on native and IndexedDB on web cache the first 250 catalog rows reached, plus saved instruments. History has a separate 10 MiB serialized payload budget, evicted in write order. Database overhead, saved items and the current in-memory session are outside that budget. An unseen symbol or range can require connectivity.
- **Watchlist.** Membership and pending changes are saved together. Newer intent wins over delayed acknowledgements. Transient failures retry. A rejected write restores the last confirmed state. The anonymous installation token lives in SecureStore on native and IndexedDB on web. The demo caps new installations at 120 per minute per API process. There is no account recovery or cross-device login.
- **Interface.** Both themes share the same typography, row geometry and chart gestures. The first eight company marks use the supplied design artwork. Other symbols use initials. Web uses a phone-width layout.

## Checks

```sh
pnpm check
# With Chrome installed and the API running
pnpm test:web
(cd apps/api && go vet ./... && go test -race ./...)
```

The Go integration tests use a separate disposable PostgreSQL database via `TEST_DATABASE_URL` and the stream service via `TEST_STREAM_URL`. Leave them unset for ordinary unit tests. Never point tests at a database you need to keep.

AI-assisted development used parallel feature ownership and a separate review. Repository instructions are in [AGENTS.md](AGENTS.md) and the [verification skill](.agents/skills/market-check/SKILL.md). Keep real market records, credentials and private references out of prompts and commits.
