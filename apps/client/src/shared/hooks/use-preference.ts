import { useCallback, useEffect, useRef, useState } from 'react';
import * as storage from '../data/storage';

export function usePreference<T extends string>(key: string, fallback: T): [T, (value: T) => void] {
  const [value, set] = useState<T>(fallback);
  const touched = useRef(false);
  useEffect(() => {
    let mounted = true;
    void storage
      .read('preference/' + key)
      .then((raw) => {
        if (mounted && !touched.current && raw !== null) set(raw as T);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [key]);
  const persist = useCallback(
    (next: T) => {
      touched.current = true;
      set(next);
      void storage.write('preference/' + key, next).catch(() => {});
    },
    [key],
  );
  return [value, persist];
}
