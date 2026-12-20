import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { duration } from '@/shared/ui/foundations';
import { slide } from '@/shared/ui/slide';
import { resist, settlePage } from '../model/swipe';

const settle = { duration: duration.swipeSettle, dampingRatio: 1, overshootClamping: true };

/** Lets a list share touches with the swipe, then hold still while the page moves. */
export interface ListSwipe {
  scroll: ReturnType<typeof Gesture.Native>;
  swiping: SharedValue<boolean>;
}

/**
 * Two pages side by side. `progress` drives the pages, switch and header on the UI thread.
 * React hears about a swipe once, when it lands on another page.
 */
export function useTabSwipe(width: number, enabled: boolean, onChange: (page: number) => void) {
  const progress = useSharedValue(0);
  const page = useSharedValue(0);
  const origin = useSharedValue(0);
  const swiping = useSharedValue(false);
  const lists = useMemo(
    () => [0, 1].map((): ListSwipe => ({ scroll: Gesture.Native(), swiping })),
    [swiping],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled && width > 0)
        .maxPointers(1)
        // Beyond this a touch is a swipe, which cancels the press on the row beneath.
        .activeOffsetX([-12, 12])
        .failOffsetY([-10, 10])
        // A gliding list claims the touch at once, which would block the swipe.
        .simultaneousWithExternalGesture(...lists.map(({ scroll }) => scroll))
        .onStart(({ translationX }) => {
          swiping.set(true);
          origin.set(progress.get() + translationX / width);
        })
        .onUpdate(({ translationX }) => {
          progress.set(resist(origin.get() - translationX / width));
        })
        .onEnd(({ velocityX }) => {
          const next = settlePage(page.get(), progress.get(), velocityX);
          if (next === page.get()) return;
          page.set(next);
          scheduleOnRN(onChange, next);
        })
        .onFinalize(() => {
          swiping.set(false);
          if (progress.get() !== page.get()) progress.set(withSpring(page.get(), settle));
        }),
    [width, enabled, onChange, lists, origin, page, progress, swiping],
  );

  const goTo = (next: number) => {
    page.set(next);
    progress.set(withTiming(next, slide));
  };
  return { progress, pan, lists, goTo };
}
