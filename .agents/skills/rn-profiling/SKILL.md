---
name: rn-profiling
description: Profile React Native client screens and interactions with actual timing, CPU/flame graphs, React renders, native frames, and memory evidence; diagnose root causes, implement authorized fixes, and re-profile in a measured optimization loop. Use for slow navigation, drawers, lists, typing, streaming chat, startup, hidden-screen work, unneeded re-renders, or memory growth. Honor measurement-only requests.
---

# React Native profiling loop

Own the client investigation from reproducing the interaction through verifying a fix. Produce real measurements and a trace-backed explanation, then iterate on the largest remaining client bottleneck. Reading source and recommending memoization does not complete a profiling request.

## Establish the focus

Use screens, routes, interactions, platform and constraints already supplied in the prompt or conversation. Do not ask for them again.

If the focus is missing, ask the user one concise question: **“Which screens and actions should I focus on, and what feels slow?”** Suggest concrete examples when useful: entering a screen, opening a drawer, selecting a list row, scrolling, typing/sending, or returning to a cached screen. Continue repository/tool discovery while waiting. Do not choose unrelated journeys in place of a required answer.

Convert the answer into an interaction contract:

- Exact starting screen and state → action → expected useful destination/content.
- Platform, device, build mode, fixture/data size, cache condition and connectivity.
- Primary metric and secondary guardrails. For example: selection-to-visible conversation, with smooth drawer closing, retained draft, bounded memory and no duplicate messages.
- User targets if provided; otherwise propose working targets after the baseline and label them assumptions. Never silently turn a frame budget into a universal screen-loading target.

Follow the task's authorization. A request to profile and fix authorizes scoped client edits and verification; a measurement-only request ends with findings. Invoking this skill alone does not authorize destructive business actions, provider changes, production load tests or unrelated backend work. This skill describes the executing agent's workflow; spawning a separate agent is optional only when separately authorized.

Read [metrics.md](references/metrics.md) when defining boundaries or interpreting measurements. Read [capture.md](references/capture.md) before running the recording workflow. Read [diagnosis.md](references/diagnosis.md) when choosing experiments and fixes. Read [rerenders.md](references/rerenders.md) when auditing re-renders, subscriptions or effects.

## Prepare and own the environment

1. Discover root and applicable ancestor `AGENTS.md`/`CLAUDE.md` instructions before inspecting or editing code. Read package scripts and relevant app configuration. Record the current commit and dirty-file inventory; preserve unrelated work.
2. Discover the repository's actual start/build commands, SDK/runtime versions, package manager and installed profiling capabilities. Own Metro, client launch/build and required local services rather than giving the user a list of commands to run. Reuse healthy services; record which process/session you created and stop only your own processes.
3. Prefer the platform requested. Otherwise use the existing runnable client/device, state the choice, and continue. Use the repo's iOS command, such as `pnpm ios` or its workspace-scoped equivalent, only after verifying the script. Do not assume Expo Go supports custom native modules.
4. Open the app and React Native DevTools. Confirm the target is the current app/runtime, that content is usable, and that an exported probe recording contains actual samples/component data. A running server, opened profiler or empty export is not successful capture.
5. Record tooling limitations early. Debug/simulator evidence is useful for diagnosis; it is not release-device evidence. If production responsiveness is the goal, verify the fix on an appropriate release/profile build and physical device when available. Release builds may require native tooling because normal DevTools is disabled.
6. Avoid measurement contamination: heavy typechecking/builds during capture, debugger pauses, frame-highlight overlays, excessive logs, simultaneous recordings and unnecessary reloads. Ensure one operator controls the device. If the user is capturing timing or asks for no taps, stop interactions until they resume control to you. Exclude unexpected taps or state changes from the measurement window.

## The loop

### 1. Capture the baseline

For every in-scope interaction:

- Define and record start and end boundaries before the action. Distinguish press handler, data ready, React commit, native animation completion, presented content and usable controls.
- Capture a short focused timeline/CPU profile and relevant React render evidence, plus a memory baseline when retention/resources matter. Use native frame tools for smoothness; a React flame graph cannot establish FPS.
- Exercise the exact flow, including the realistic data size and warm/cold condition. Include idle/hidden-screen work and a longer typing/streaming or repeated-navigation window when those are relevant.
- Use several matched repetitions for quick interactions when practical; three is a useful starting sample, not a p95 dataset. Save every value and sample count. Separate cold and warm runs. Record a single observation honestly when repetition is costly.
- Preserve raw evidence outside the source tree or in an ignored artifact directory. Record a compact experiment ledger: capture ID, interaction, environment, fixture, boundaries, observations and validity. Do not create repository report docs unless requested.

### 2. Explain the bottleneck

Inspect the action's time window, not just whole-session totals. Find the critical path and the most costly relevant stack/component or retained object. Trace it back to the source, including subscription/context triggers and SDK/library behavior when implicated.

Write a falsifiable hypothesis before editing:

> During [interaction], [specific trigger] repeats/blocks [specific work]. Capture [ID/time range] shows [cost/count/retention]. Changing [mechanism] should improve [metric] while preserving [guardrails].

Separate observation from inference. Use counter-experiments or narrower instrumentation when the trace does not explain causality. Do not equate an expensive-looking function with the reason for the user's wait. Keep client upload, queue/provider delay, sync publication and rendering separate; correlate IDs/timings if authorized evidence exists. If the dominant wait is outside the client, report it and continue any meaningful in-scope client fixes without pretending client work solved it.

### 3. Apply a scoped fix

Choose the smallest change that removes proven work from the critical path, prevents unnecessary work, or bounds retained resources. Prefer one hypothesis per iteration; record a small coupled set when changes cannot sensibly be separated.

Keep useful UI immediate: show valid cached content, preserve the mounted shell and input state, prepare likely work within bounded budgets, and show local feedback for owned actions when correctness permits. Keep progress/failure feedback honest. Do not hide slow work behind arbitrary delays, spinners, fabricated progress or blank screens.

Preserve query correctness, tenant/user scope, expiry, offline recovery, visual spacing/padding and selected states, accessibility, reduced motion, navigation/back behavior, pagination, draft/scroll state and retry/cancellation semantics. Stable optimistic IDs must reconcile exactly once; check the entire local-save → provisional row → upload gap → server echo path.

Do not introduce unbounded caches/prefetch, pre-mount every screen, pause necessary background operations, remove validations, or weaken access checks to lower a number. SDK patches must target the installed version, preserve other consumers and be registered through the repo's package tooling.

### 4. Verify behavior and re-profile

Run focused checks appropriate to the change and repository policy. If temporary investigation tests are used, remove them when policy requires; never leave prohibited regression files. Record existing failures and checks that did not finish instead of claiming a green build.

Replay the same interaction contract and measurement boundaries with comparable device/build, fixture, cache, connectivity and profiler settings. Re-profile after applying the fix; reload/rebuild only as needed for source, SDK patch or native changes. Verify the running app contains the change before interpreting results.

Compare primary metric, CPU/render attribution, frame evidence and memory/UX guardrails. Look for work merely shifted earlier, work now appearing on hidden screens, increased memory, missing/duplicated content, input loss or stale data. Reverse your own ineffective/regressive change, refine the hypothesis and repeat. Preserve the user's other edits.

### 5. Continue or finish

Continue while an identified, actionable client bottleneck remains in the agreed scope and authorized budget. Improvement in one headline number does not complete a multi-interaction request.

Finish when the in-scope interactions have a measured before/after result, the targeted root cause is removed or the agreed target is met, and behavior/resource guardrails hold. If no numeric target was supplied, stop when identified causes are fixed and matched captures show no justified remaining client change; do not chase theoretical zero renders or zero latency.

A concrete blocker, repeated experiments without measurable benefit, an external dominant bottleneck with no further justified client fix, or an explicit time/tool budget is a legitimate stopping boundary. Report what remains unresolved and the next evidence needed. Do not loop indefinitely, repeat a broken tool without adapting, or broaden into backend redesign automatically. If the user requests only a pause, preserve the ledger and stop work.

## Evidence and communication

During the loop, give concise updates on the measured cause, current experiment and remaining uncertainty. Use actual values; avoid promises about gains before the re-profile.

The final response should contain:

- Scope and environment, before/after values with units, sample counts and precise boundaries.
- Implemented mechanisms and the trace evidence supporting each root-cause conclusion.
- Memory/frame/UX guardrails, limitations, residual bottlenecks and validation status.
- Links to local raw captures and a usable flame-graph/timeline viewer when generated; identify the importing tool/format. An aggregate flame graph must be labelled as aggregate, not a timeline.
- Setup-sensitive changes: patches/dependencies/lockfile, configuration/native settings, schema/sync/env/provider changes, or an explicit statement that none occurred. State which services remain running and confirm temporary instrumentation was cleaned up.

Do not generate a standalone report document by default. Keep the findings in the response and the raw measurements in the artifact ledger. If asked to create a document, respect the requested destination/format.
