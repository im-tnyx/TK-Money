import { useRef } from 'react';

export function createSheetBodyRetention<T>() {
  let retained: { scope: readonly unknown[]; value: T } | null = null;
  return Object.freeze({
    select(visible: boolean, value: T, scope: readonly unknown[] | null): T | null {
      if (!scope || !retained || retained.scope.length !== scope.length || retained.scope.some((key, i) => key !== scope[i])) retained = null;
      if (scope && visible) retained = { scope: [...scope], value };
      return retained?.value ?? null;
    },
  });
}

/** Reuse BottomSheet's visible/contentMounted contract during native dismissal.
 * No timer or second animation owner. The hidden body is noninteractive;
 * changed owner/scene/currency scope immediately discards it. */
export function useRetainedSheetBody<T>(visible: boolean, value: T, scope: readonly unknown[] | null): T | null {
  const retained = useRef<ReturnType<typeof createSheetBodyRetention<T>> | null>(null);
  if (!retained.current) retained.current = createSheetBodyRetention<T>();
  return retained.current.select(visible, value, scope);
}
