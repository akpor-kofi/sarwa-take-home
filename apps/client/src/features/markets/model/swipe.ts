const FLICK = 500; // points per second
const COMMIT = 0.3; // share of the width

/** Which of two pages a released swipe lands on. Progress runs from page 0 to page 1. */
export function settlePage(page: number, progress: number, velocityX: number) {
  'worklet';
  if (velocityX < -FLICK) return 1;
  if (velocityX > FLICK) return 0;
  return progress > (page === 0 ? COMMIT : 1 - COMMIT) ? 1 : 0;
}

/** Follow the finger between the pages and resist beyond them. */
export function resist(progress: number) {
  'worklet';
  if (progress < 0) return progress * 0.3;
  if (progress > 1) return 1 + (progress - 1) * 0.3;
  return progress;
}
