# What “performance” means

Choose metrics from the actual complaint. Record the boundary, unit and measurement source for every number. A faster screen commit, smoother animation, fewer renders and smaller heap are different outcomes; none is a substitute for the others.

## Metric map

| Dimension                     | Useful measurements                                                                                                                  | Boundary/tool evidence                                                                       | Interpretation                                                                                                                         |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Touch/input responsiveness    | Tap-to-feedback, input-to-visible character, event dispatch/handler delay, handler duration                                          | Native input event if available, JS handler mark, content/presentation observation           | Handler-start timing omits time waiting for JS to receive the event. Delayed press recognition may be intentional scroll/tap behavior. |
| Navigation and useful content | Action-to-first destination content, cached-content display, time until primary controls work, blank/loading duration                | Action mark → meaningful React commit or observed presented content → interactivity          | An empty shell, list data array and complete useful screen need separate endpoints.                                                    |
| Animation and scrolling       | Transition completion, frame-time distribution, hitches/missed deadlines, scrolling blanks                                           | Native transition signal; platform frame trace; bounded video/screenshot observations        | Transition duration can be intentional. Jank and time-to-content must be assessed separately.                                          |
| React work                    | Commits per interaction, rendered component instances, self/inclusive render time, mounts/remounts, largest render interval          | React Profiler and React tracks; component/trigger attribution                               | A render is not inherently wasteful. Counts and costs matter; render durations do not count GPU frames.                                |
| JavaScript work               | Sampled self/inclusive CPU, busy periods, synchronous blocks, repeated calls, idle CPU                                               | Runtime CPU profile, chronological execution trace, targeted counters                        | Sampling estimates CPU attribution. Waiting on a promise is not the same as blocking JS.                                               |
| Lists                         | First visible rows, row mounts/remeasures, blank area, scroll stability, next-page availability, footprint vs item count             | Virtualizer/component trace and visible list observations                                    | Returning all records is not painting all records. Test variable rows and realistic long lists.                                        |
| Data/database/sync            | Compilation vs execution vs decoding time, reads/watches, subscription notifications, checkpoint refresh, local write time           | Scoped marks, sampled query stacks, query/listener counters and request events               | Avoid attributing a compilation stack to slow SQL execution without query evidence.                                                    |
| Streaming/chat/actions        | Immediate own-message feedback, durable-save time, queued/claimed state, first reply preview, completion, update cadence, reveal lag | Operation/message correlation, client state marks, authorized server timing, visible commits | First server token, first synced preview, first rendered preview and finished visual reveal are different.                             |
| Startup                       | Cold process start, warm foreground, runtime/module initialization, first useful content and interactivity                           | Native launch trace and JS marks                                                             | Metro bundling, download and dev-client launch are separate development costs.                                                         |
| Memory/resources              | JS allocated/reserved/external bytes, native footprint/RSS, peak, retained growth over repeated cycles, cache/listener counts        | Runtime/heap snapshots and native memory tools; same-state comparisons                       | Native textures/images and profiler buffers may dominate while JS heap stays flat.                                                     |
| Background/idle/energy        | Hidden-screen renders/queries, timers/listeners, CPU while idle, unnecessary requests; actual energy/thermal data if available       | Fixed idle/hidden windows and native energy tools                                            | Less work may help energy, but CPU or render counts alone do not measure battery savings.                                              |

## Boundaries for a screen interaction

Maintain separate milestones when relevant:

1. Input received / press handler starts. Identify which start was observable.
2. Immediate feedback or selected state appears.
3. Required data is available.
4. Destination shell commits.
5. Meaningful visible rows/content commit.
6. Native presentation or animation completes.
7. Controls become usable and the user can perform the next action.
8. Background refresh or operation completes.

Use a monotonic clock for durations. A React commit observer is a commit proxy; it cannot prove exact first-pixel presentation. An animation completion callback observed on JS includes any callback-delivery delay. An `onLayout` callback, `requestAnimationFrame` or `setTimeout` is not proof that pixels were displayed. Video/screenshot observations provide a bounded interval governed by their sampling rate, not sub-millisecond precision.

For chat, an example contract is **Send → own question row**, **Send → durable local write**, **Send → server queued/claimed observation**, **Send → first preview**, and **Send → completed reply**. Test typing separately from streaming and long-history scrolling. Provider length/content differences and network/queue conditions confound response-time comparisons; use a repeatable harmless prompt and record lengths.

## Frames and thread budgets

The refresh deadline is `1000 / refreshRateHz` milliseconds: about 16.67 ms at 60 Hz, 11.11 ms at 90 Hz and 8.33 ms at 120 Hz. Verify the actual active refresh rate instead of inferring it from the device's maximum specification.

JS and native/UI work have different scheduling paths. A native-driven animation can remain smooth while JS feedback is delayed. Capture the implicated thread and native frame evidence before diagnosing the cause. A React render over 16.67 ms is a warning worth investigation at 60 Hz, not a measured dropped frame. A generic “long task >50 ms” count is a diagnostic convention, not a native frame budget.

When native frames are unavailable, mark FPS, hitches and dropped-frame counts **unmeasured**. Report the actual JS/render observations and any visible symptoms without calculating fictitious FPS from commit durations. Confirm production claims on appropriate device/build evidence. See the [React Native performance overview](https://reactnative.dev/docs/performance).

## Reading CPU and React flame graphs

- **Self/exclusive time**: sampled work attributed to the frame itself; useful for expensive leaf computation.
- **Inclusive time**: work through the frame and descendants; useful for identifying a costly call path. Parent and child durations overlap. Never add them as independent costs.
- **CPU samples vs wall time**: CPU is attributed execution; wall latency also contains waits, scheduling and native/network work. State sample interval/method when known and whether idle was excluded.
- **Aggregated flame graph**: width aggregates stacks across a window. It shows where execution was spent, not chronological event order. Use a timeline for the critical path.
- **React self render time** excludes descendants; tree/inclusive time contains them. Summing overlapping component totals can double-count. Confirm what the exported format means.
- **Instance counts** may include retained/inactive screens and multiple instances. Map IDs to the active route when measuring first content. Do not mistake an old retained row for the new destination's first paint.

Use source maps/display names when available. Anonymous or unmounted frames are unresolved attribution, not evidence of a specific component. A trace containing only idle or empty React data is an invalid capture. Never compare a short action's wall latency with whole-session CPU savings as though one explains the other.

## Memory experiments

Record what each counter means and use MiB consistently (`bytes / 1024²`). JS allocated bytes, VM reserved capacity, external resources, native physical footprint and RSS are distinct measures.

For suspected growth:

1. Establish a settled same-screen baseline, with a known cache and profiling configuration.
2. Repeat the suspected navigation, drawer, list or streaming cycle with the same fixture. Record sample values at the same phase and wait interval.
3. Return to the same settled state. Compare retained objects/resources, not only the maximum while entering a screen.
4. Where supported, compare like-for-like post-GC heaps and heap retainers. Force GC only for a labelled retention experiment; do not insert GC into normal latency measurements.
5. Continue enough cycles to distinguish bounded cache filling from sustained growth. Record plateau, listener/subscription cleanup and scope changes. A single before/after value is not leak proof.

Heap snapshots, allocation recording, DevTools request buffers, multiple runtime hosts after reloads and instrumentation can retain memory themselves. Native memory tools are needed for image/surface/native resource retention. A cache that improves warm timing by consuming memory is an explicit tradeoff with a size/TTL/eviction budget.

## Matched comparison and uncertainty

Keep device/build/runtime, fixtures and record counts, connectivity, viewport/orientation, animation settings, clock boundaries, observer overhead and cache state comparable. Separate cold, warm and offline runs. Alternate baseline/fix runs when feasible if temporal network or thermal drift could bias a result.

Save raw repetitions and valid/excluded windows. With a small sample, report median and range plus `n`; do not label the maximum of three runs p95. A p95 needs a meaningful larger dataset and an explicit percentile method. Single runs must be called observations. Round output to precision supported by the instrument.

Do not compare whole-recording render totals without recording length/action count. Report per-action or comparable-window results; give broader totals separately. If a primary endpoint improves but completion, frames, memory or correctness regresses, report both and investigate before keeping the fix. If runtime overhead differs, disclose it or record an uninstrumented confirmation.
