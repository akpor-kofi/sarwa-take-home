import { useCallback, useRef, useLayoutEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import type { Point } from '@/shared/data/types';

// A selection keeps the observations and scale from gesture activation until release.
type Selection = { points: Point[]; index: number };

export function useChartScrub(
  points: Point[],
  width: number,
  reduced: boolean,
  onSelect: (point: Point | null) => void,
) {
  const [selection, setSelection] = useState<Selection | null>(null);

  const latest = useRef(points);
  const held = useRef<Selection | null>(null);
  useLayoutEffect(() => {
    latest.current = points;
  }, [points]);
  const select = useCallback(
    (index: number) => {
      const current = held.current;
      const series = current?.points ?? latest.current;
      if (!series.length) return;
      const next = Math.max(0, Math.min(series.length - 1, index));
      if (current?.index === next) return;
      if (!current && !reduced && Platform.OS !== 'web')
        void Haptics.selectionAsync().catch(() => {});
      held.current = { points: series, index: next };
      setSelection(held.current);
      onSelect(series[next]);
    },
    [onSelect, reduced],
  );
  const clear = useCallback(() => {
    held.current = null;
    setSelection(null);
    onSelect(null);
  }, [onSelect]);
  const enabled = points.length > 0;
  const pan = useMemo(() => {
    const inspect = ({ x }: { x: number }) =>
      select(
        Math.round(
          (x / Math.max(1, width - 14)) * ((held.current?.points ?? latest.current).length - 1),
        ),
      );
    // Gesture registration stores these handlers. Only pointer events read the refs.
    /* eslint-disable react-hooks/refs */
    return Gesture.Pan()
      .runOnJS(true)
      .enabled(enabled)
      .hitSlop({ left: -24 })
      .activeOffsetX([-4, 4])
      .failOffsetY([-10, 10])
      .maxPointers(1)
      .onStart(inspect)
      .onUpdate(inspect)
      .onFinalize(clear);
    /* eslint-enable react-hooks/refs */
  }, [width, enabled, select, clear]);
  return { selection, pan, select, clear };
}
