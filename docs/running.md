# Running and checking Markets

## Hosted API (default)

Use Node 22 LTS (22.14 or later) and pnpm 11.6. Run from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Press **w** for web. For native builds, use `pnpm ios` with Xcode and CocoaPods or `pnpm android` with Android Studio and the Android SDK. Both HTTP and the live WebSocket use the same Railway server. [Check API readiness](https://api-production-c4bf1c74.up.railway.app/health/ready) (HTTP 200 with an empty body).

## Local backend

With Docker Compose v2 installed, stop the current Metro process, then run `pnpm dev:local` from the root. Compose builds the Go API, starts PostgreSQL 17 and Durable Streams, and prepares the database. The command starts Metro with `EXPO_PUBLIC_API_URL=local`. Stop the stack with `docker compose down`. Named volumes retain history and watchlists. Use `docker compose down -v` to start fresh.

To select a backend manually, set one value in `apps/client/.env.local` and restart Metro with `pnpm dev`. Remove the override to return to Railway. Keep this file out of Git.

| EXPO_PUBLIC_API_URL | Connection |
| --- | --- |
| Unset | `https://api-production-c4bf1c74.up.railway.app` |
| `local` | Port 8080 on the browser or Metro host, with emulator fallbacks |
| `http://192.168.1.10:8080` | Example custom address. Replace the IP with your computer’s LAN address and omit `/v1`. |

The hosted and local backends have separate cached charts, quotes, installation tokens and watchlists. Switching back restores that backend’s saved state.

- The local API listens on port 8080. Check `curl -f http://localhost:8080/health/ready`. PostgreSQL is bound to localhost on port 5447.
- The app follows system appearance. Set `EXPO_PUBLIC_THEME=dark` or `light` in `apps/client/.env.local` for a fixed theme. Restart Metro after changes.
- On a phone, use the same network and set `EXPO_PUBLIC_API_URL=http://<computer-lan-ip>:8080` if Expo cannot infer the host. Browser WebSockets accept localhost and 127.0.0.1. For LAN browser access, set the frontend host and port before starting Compose, for example `WEB_ORIGIN=192.168.1.10:8081 pnpm dev:local`.
- On iOS, pnpm automatically applies a [Swift compatibility patch](../patches/expo-modules-jsi@58.0.24.patch) for Xcode 26.2. It narrows Expo's existing `nonisolated(unsafe)` annotation to the synchronous encoding callback. Recheck whether the patch is needed when upgrading `expo-modules-jsi`.
- For a quick in-memory run without Docker use `cd apps/api && go run .` with Go 1.27.1 and `EXPO_PUBLIC_API_URL=local pnpm web` from the root in a second terminal. Server state resets on exit. The client cache survives.

## Try it

1. Open Apple, scrub the chart and hold through a quote update. The selection stays fixed until release. Compare 1D, 1W, 1M, YTD and 1Y.
2. Star a stock and return to Markets. Switch to Watchlist, then tap the period in the summary to compare today with the price when you added it.
3. With `pnpm dev:local`, run `docker compose stop api` with a populated list. Change a star, reopen the app and check the local result. Run `docker compose start api` to reconnect. On web the frontend itself still needs to load from Metro.
4. Search by ticker or company. Scroll past the first 25 instruments. For larger local datasets run `MARKET_SIZE=1000 docker compose up -d api` or use 10000. The standard catalog has 100 companies. Additional symbols are generated for stress tests.

## Checks

```sh
pnpm check
# With Chrome installed and the local API running
EXPO_PUBLIC_API_URL=local pnpm test:web
(cd apps/api && go vet ./... && go test -race ./...)
```

The Go integration tests use a separate disposable PostgreSQL database via `TEST_DATABASE_URL` and the stream service via `TEST_STREAM_URL`. Leave them unset for ordinary unit tests. Never point tests at a database you need to keep.
