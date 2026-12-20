# Re-render audit

Use this when asked to find unneeded re-renders, or when a trace shows components rendering without new content. The aim is to remove work nobody sees, so count renders before editing and again after.

## Find the suspects

1. List every subscription to changing data: store selectors, contexts, queries and sockets. For each, note which component re-renders and what it draws from the value.
2. Flag these patterns:
   - **A parent subscribes to live data and passes it down.** Everything beside the consumer renders too. Conditional UI such as `tab === 'x'` is rarely the cost. Look for the subscription it encouraged in the shared parent.
   - **A covered screen is still subscribed.** Stack navigators can keep the previous screen mounted. Check what it does while another screen is open.
   - **A list subscribes to whole records but only needs IDs.** Select the IDs with a shallow comparison and let each row subscribe to its own record.
   - **Static controls sit beside per-frame state.** Scrubbing, dragging and typing re-render their siblings at every step.
   - **A selector returns a new object each time**, or a memoized child receives an inline callback, object or element.
3. Leave components that draw the changing value. Leave cheap renders where a split would add more code than it saves, and say so.

## Count them

Wrap each screen in its own `Profiler`, so hidden and visible work are reported separately. Add a temporary counter to each suspect and script the same steps every run:

- idle on each screen and tab while data changes
- a second screen open on top of the first
- a continuous gesture with a fixed number of steps
- going back, which shows the cost of catching up

Report renders per window beside React time. Counts explain the cause; time shows whether it matters.

## Trust the numbers

- **Prove which version ran.** A dev server started with `CI=1` may not watch files and can serve the old bundle. Restart it for each version and check for a count that must differ. Identical results before and after are a warning sign.
- **Copy the counters when a window closes.** A shared object keeps counting into the next step.
- **Alternate the versions** and take at least three runs of each.
- **Check every run for interference.** A tap on the simulator or a reconnect changes the counts. Exclude the run, keep its data, say why and replace it.
- **Report regressions too.** If one screen gets slower while the total improves, publish both, even without an explanation.
- Work in a separate worktree so probes never reach the user's files. Remove it afterwards.

## Fix by moving the subscription

Prefer these in order:

1. Move the subscription into the component that draws the value.
2. Narrow the selector to the part it needs.
3. Pause it while the screen is covered, and read the latest value on return.
4. Memoize a static sibling and keep its props stable.

Pausing needs both no listener and a stable snapshot. With an external store:

```tsx
const ignore = () => () => {};

function useLive<T>(select: (state: State) => T) {
  const focused = useIsFocused();
  return useSyncExternalStore(focused ? store.subscribe : ignore, () => select(store.getState()));
}
```

`select` must return the same reference when nothing changed. Test that the covered screen stays still and shows the newest value on return. Check the back gesture too, since older values can be visible until it completes. Prefer this to freezing the whole screen unless you have tested gestures, animations and list position with freezing on.

## Check effects at the same time

- Each effect should synchronize with something outside React. Calculate derived values during render.
- Timers, listeners and subscriptions need cleanup. Async results must be ignored after unmount or a key change.
- Check whether the animation library cancels endless animations itself before reporting a leak.
- Look closely at refs read during render and at state set during render. The latter needs a guard.
- Run the flows under `StrictMode` in a temporary copy. If something breaks, repeat it without `StrictMode`, on the previous commit and with a bare library component before blaming app code.
