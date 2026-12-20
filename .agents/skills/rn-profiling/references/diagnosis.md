# Root causes and optimization experiments

This is a hypothesis menu, not a checklist of edits. Select an experiment only after a trace or targeted observation implicates its mechanism. Existing optimized behavior and SDK patches must be inspected before changing them again.

## Follow the critical path

Take the slow interaction's marks and inspect work between them. Separate synchronous CPU, scheduling, React reconciliation/commit, native presentation, asset creation, data reads and external waits. Find what blocks the meaningful endpoint; a costly background branch may be worth fixing without being the cause of that endpoint.

Keep one ledger entry per experiment:

`interaction/window → observed trigger and cost → source/cause hypothesis → scoped change → matched after result → correctness/resource guardrails → keep/revert/next evidence`

When a suspected cause cannot be distinguished by sampling, add a narrow counter/mark or isolate the input. For example, hold sync status steady, compare visible vs hidden lifecycle, use a cached transcript, compare long vs short history, or defer one proven nonessential initialization. Do not disable access, synchronization or validation just to get a faster result.

## Common mechanisms

| Evidence                                                          | Investigate                                                                          | Candidate experiment                                                                                                 | Guardrail                                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Hidden widgets render/query during another screen's typing/sync   | Parent vs leaf focus, foreground activity, broad status/context subscriptions        | Pause the hidden leaf's live watch; select a stable primitive instead of the entire status object                    | Keep snapshots warm, resume correctly, retain required background sync                                                       |
| Query checks repeatedly compile identical SQL                     | Adapter construction, query identity/key and SDK change detection                    | Cache compilation per correct database/full query key while retaining execution/decoding                             | Changed bindings, tenant/scope or DB identity invalidate; results still update                                               |
| Global state changes fan out across many components               | Provider value identity, selector breadth, prop chains and hook triggers             | Narrow subscriptions/derived values; isolate a changing provider; reuse stable callbacks where it prevents real work | Snapshot stability and listener cleanup; no stale closures or missed updates                                                 |
| Drawer mounts many paragraph/link rows or formats all dates       | List adapter, row geometry and prop identities                                       | Virtualize visible rows; memoize proven expensive scalar row work                                                    | Variable heights, list/row insets and selected backgrounds, accessibility, next page, refresh, scroll and web modifier-click |
| Selecting a conversation remounts the whole chat/navigation shell | Route identity, retained screens, transition boundary                                | Reuse the mounted route where semantics allow; switch content after real transition completion                       | Back/deep links, current-row selection, draft/scroll ownership and rapid A→B→A                                               |
| Entry has a large avatar/image/surface bake                       | Cold resource creation vs component mount                                            | Bounded preparation during an appropriate focused idle period; reuse resources by complete key                       | Cancel on blur, retain memory limits, correct device scale/theme and web behavior                                            |
| Streaming reveals repeatedly parse the unchanged whole body       | Parsing/formatting keyed to reveal index vs new text                                 | Reuse parsed/display text until actual input changes; avoid rescanning all history per update                        | New chunks, partial tokens, whitespace/markdown semantics and reveal cadence                                                 |
| Local send waits for durable write before showing own input       | Submission path and safe optimistic identity                                         | Immediate current-owner feedback using the same IDs as the durable transaction                                       | Preserve draft on failure; no duplicate/disappearing bubble, scope leak or fabricated saved status                           |
| Large lists stutter/blank while scrolling                         | Render cost, virtualization window, measurements/recycling                           | Tune the existing virtualizer based on measured blanking/mount cost                                                  | Memory, variable content, focus, stable keys and scroll anchoring                                                            |
| Idle memory/CPU grows after repeating the flow                    | Timers, subscriptions, async callbacks, caches, retained routes and native resources | Fix lifecycle cleanup; bound cache entries/bytes/TTL and cancel obsolete work                                        | Offline reuse, completion/retry and resource correctness                                                                     |

Do not add `memo` everywhere. Identify the actual trigger, whether the subtree's work is expensive, and whether the repository uses React Compiler. A changing context or external-store snapshot can bypass otherwise stable props. A whole-status subscription can make a memoized query component render on unrelated progress updates; investigate both app hooks and SDK internals when supported by evidence.

An external-store selector must return stable snapshots when the selected value has not changed. Disabled consumers need both no listener and a stable inactive snapshot; removing only the listener may still allow consistency checks to see changing data. Include database identity in stream construction, cleanup and derived status invalidation. Verify explicit stream consumers still update even when no-stream consumers stop listening.

A compilation cache must include every binding represented by its contract and must preserve the original executor's nested-row decoding. Audit query-key completeness at affected callers before relying on it. A global unbounded SQL/result cache is a different change and usually an unjustified expansion.

## Instant-feeling UX with honest state

Prefer removing unnecessary work and using already-valid content over inserting additional loading states. Preserve the shell, keep useful cached data visible during refresh, prepare likely resources within an explicit budget, and avoid expensive nonessential work on the tap path. Account for preparation cost in idle CPU/memory and cold-entry measurements; shifted work is not eliminated work.

Optimistic feedback represents the user's own authorized action, not proof of server completion. Use stable client-generated identity where supported, show queued/saving/failed state accurately, and keep exactly one item across local provisional state and authoritative echo. If a provisional row can disappear during upload, do not retire the own pending item on that provisional row alone. Prove the chosen retirement signal is authoritative in this app. Historical rows still require the app's access and parent/scope proof.

Validate rapid navigation, same-conversation selection, edits made while a save is pending, failure/retry and lifecycle cleanup. Test relevant expiry, access revocation and offline recovery paths when changing cache/subscription/optimistic behavior. An extra spinner or fake progress indication does not solve a slow client.

## External delay and residual work

If the own row paints quickly but the reply starts late, correlate local save, upload acceptance, queue claim, provider first token and sync publication. Client-observed queued/claimed states can lag server events. Without correlated evidence, classify the missing interval as unresolved rather than naming the provider as the confirmed cause.

Likewise, zero hidden-widget renders does not mean all hidden-screen work is gone. Check retained Home/providers, keyboard contexts, status observers, direct query helpers, timers and native work. Record remaining inexpensive work honestly; change it only when its cost, retention or side effects justify the next iteration.

## Repository-sensitive changes

For a pnpm SDK patch, inspect the installed version and exports, patch the runtime path and any corresponding source required by the package, register it through pnpm, and verify a frozen install. Test both the optimized case and consumers whose behavior must remain live, including stream removal and database replacement. Record the patch/lockfile setup and upgrade maintenance requirement.

Honor repository-specific local-first transaction rules: client IDs, durable side effects, queued metadata and server reuse must remain consistent. Performance work does not authorize schema/sync-rule/provider changes automatically. If changes cross that boundary, establish whether they are already in scope; otherwise report the boundary and complete the client work that is authorized.
