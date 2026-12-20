# Capture and environment ownership

Use this procedure as a decision guide. Discover the installed runtime and available tools; do not copy old SDK internals, device IDs, port numbers or debugger domains blindly.

## Prepare a repeatable run

Record the repository revision/dirty state, app/bundle identifier, runtime/React/Expo versions, device/OS, simulator vs physical device, build mode and active refresh rate if observable. Name each interaction and specify data size, scroll position, input text, cache state and connectivity. Prefer synthetic or already authorized local fixtures; avoid invoking real business operations just to generate load.

Save raw captures in a dedicated directory outside the repository or an ignored directory, with short capture IDs. A useful layout is `run-id/01-entry/`, `02-drawer/`, `03-select/`, `04-typing/`, `05-send/`, `06-retention/`, each containing the actual supported exports and a compact JSON/CSV ledger. Create only the files the tool produces; do not use extensions that imply a format the content does not match.

Keep a process ledger: command, PID/session, port, purpose, ownership and intended cleanup. Discover a listener before restarting it. Reuse a healthy API/sync service without taking over unrelated user processes. Start Metro/native development build from the repository's scripts, verify the build/installation completes and then verify app content.

For iOS, official `simctl` discovery/launch commands and `xctrace` template discovery can help identify the target and native tooling. For Android, discover the actual emulator/device and package via the installed platform tools. Use the environment's permitted UI automation for taps and input; terminal lifecycle commands do not grant permission to bypass restrictions on UI interaction.

Avoid foregrounding/relaunching the app inside a measured warm interaction. If a rebuild/restart is needed, allow hydration and required asset loading to settle, then begin a new labelled run. Persistent local data and caches often survive process restart: state exactly what “cold” means.

## Pick the instruments

| Question                                         | Preferred instrument                                                                  | Additional evidence                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Where does JS time go during the action?         | React Native DevTools Performance timeline or supported runtime CPU profiler          | Marks and sampled self/inclusive stacks                      |
| Which components repeat expensive work and why?  | React Profiler / React performance tracks                                             | Changed props/hooks/context/subscriptions and mount identity |
| Is the drawer/list animation actually smooth?    | Native frame/hitch tooling in Xcode Instruments or Android's available system tooling | UI observations/video and JS/native transition boundaries    |
| What retains JS objects?                         | DevTools heap snapshots / allocation recording                                        | Repeated same-state cycles and retainers                     |
| What consumes native memory?                     | Native allocations/footprint tooling                                                  | JS heap, resource/cache sizes and lifecycle cleanup          |
| Is the wait data, upload, sync or provider work? | Supported Network panel and scoped phase marks                                        | Correlated operation state and authorized server evidence    |

React Native DevTools includes React profiling and JS heap inspection; the Performance panel provides execution/React/custom timing tracks on supported versions. Network visibility depends on runtime and transport, so verify that the actual fetch/stream/native transport appears instead of assuming every request is captured. See the [official DevTools guide](https://reactnative.dev/docs/react-native-devtools).

Open DevTools via the dev menu or the CLI's supported shortcut, commonly `j`. Normal DevTools is disabled in release builds; use the appropriate native/profile tooling for release verification. See [debugging basics](https://reactnative.dev/docs/debugging).

Do not run remotely debugged JS in a different engine and label it Hermes/device CPU performance. If only Debug/simulator evidence is available, continue useful diagnosis and disclose the scope of the conclusion.

## UI capture or protocol capture

Prefer the built-in recorder when accessible. If automation needs protocol capture:

1. Discover the current Metro/runtime inspector target from its exposed discovery interface. Match the app/device and live runtime. Never reuse an old WebSocket after a process restart or assume the first target is correct.
2. Probe a short capture with the supported protocol/domain and confirm nonempty samples, valid timestamps and usable source/component names. Missing methods indicate a capability/version issue; use a supported alternative rather than pretending the call worked.
3. Use a task-local harness with explicit connection, start, stop, export and cleanup. Wait for completion of a trace export before consuming it. Save raw chronological data before deriving CPU/flame-graph summaries.
4. When additional React backend data is required, verify the installed backend/profiling support. Private globals and dispatchers are version-specific; inspect capabilities/current source before using them and isolate the integration. Prefer public UI exports.
5. Restore instrumentation and detach after capture. Do not leave wrapped callbacks, ongoing trace sessions, inspector clients or large global arrays in the user's running app.

Runtime hosts left by full reloads can make traces confusing or disconnect the profiler. If attribution/recording breaks, stop the recorder, preserve evidence, reconnect to the live target, and use a clean owned app restart when warranted. Begin a new run; do not combine pre/post-restart data as one uninterrupted interaction.

## Instrument the boundaries carefully

Use supported User Timing marks for named action/data/save/stream phases. Label whether the start is native input, JS dispatch or `onPress`; log intentional delays separately when measuring tap responsiveness. Add a narrowly scoped commit observer only when existing tracks cannot answer the content boundary, and attribute only rows for the active conversation/screen.

Prefer existing lifecycle/animation completion signals. A guessed delay such as `setTimeout(..., 300)` is not completion. Keep observer work small, measure overhead when material, and use the same observers for before/after. Avoid full-tree traversal or serializing a large object on every streaming/input tick when a small counter/ID suffices.

Capture sizes and anonymized ordinal IDs rather than message bodies, customer details or authentication/request headers when those values are sufficient. Profiles and heap snapshots may still contain sensitive app data; keep them local and do not upload to a hosted viewer without authorization for that data/destination.

For a drawer → conversation flow, useful phases are opening start, animation fully open, selection, closing start, close completion, destination data, active destination row commit and displayed/interactable content. For a streamed reply, measure state/row identity through the whole upload/reconciliation cycle, not only the first optimistic commit.

## Stop, export and verify

- Stop at a known window end and export the timeline/CPU/React artifacts supported by the tool. Confirm the capture duration/sample arrays/commit data are internally consistent.
- Record which actions occurred and mark external taps, errors, reconnects and unexpected state as invalid windows. Keep rejected raw runs for diagnosis, but exclude them from headline comparisons.
- If deriving a filtered window, apply the same time bounds to sample deltas, React commits and observations. Retain source-map metadata as needed. An unfiltered source trace copied to a filtered filename must be explicitly identified as unfiltered; better keep its original filename and reference the window.
- An aggregate flame graph should expose sample weights and self/inclusive attribution, label idle filtering, and allow locating the responsible call path. A chronological trace is needed to explain event ordering.
- Open at least one deliverable export/viewer and verify it contains the measured flow. Raw React backend JSON is not necessarily a frontend React Profiler import file. Test the intended import path or label the file for custom analysis.
- Preserve the ledger with precise numbers even if the user wants no written report. Deliver links to actual artifacts, not fictional paths or inaccessible hosted URLs.

## Cleanup and recovery

Stop all active CPU/React/memory recordings. Restore monkey-patched callbacks and remove temporary counters/listeners/source instrumentation; verify no tracing remains active. Remove investigation fixtures in accordance with repository test policy. Record any intentional permanent telemetry separately.

After an SDK patch, verify the frozen install applies it and restart Metro when its resolver/cache still holds the previous dependency. Rebuild the native app only when native changes require it. Check that the user can run the final app, then leave requested development services healthy or stop only the services you own according to the task's preference.

If tools fail, distinguish the concrete cause: bundle/startup not finished, unreachable interface/address family, wrong device/target, unsupported domain, stale runtime, empty export, profiler overhead or unusable permissions. Resolve the cause and retry a focused probe. A large rebuild is not the default remedy for every capture error. If evidence cannot be obtained, state the blocker and unmeasured metrics; do not replace profiling with invented numbers.
