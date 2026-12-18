---
name: markets-motion
description: Review motion continuity and interruptions in the Markets header, live rows and chart.
---

For each transition, identify the user action, the element to follow and what should happen if the action reverses halfway.

1. Scroll, reverse, open search and cancel before the keyboard settles. Check title position, focus, list offset and the active tab. Compare both themes.
2. Change a quote while dragging the chart. The selected value and date stay together. On release, show the newest quote once. Try a vertical scroll starting on the chart.
3. Fling the list through a price update. A recycled row must start at its new instrument’s value. A repeated price needs no animation.
4. Replay loading with a slow connection. Check that placeholders preserve geometry and that the empty-state illustration settles. Repeat with reduced motion enabled.
5. For a reported hitch, record device, build and dataset. Measure JS frame gaps separately from UI frame intervals. Check the first visible response as well as completion.
