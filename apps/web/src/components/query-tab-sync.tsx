'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Syncs a workspace tab state with the `?tab=` URL query parameter.
 * Must be rendered inside a `<Suspense>` boundary for Next.js static prerendering.
 */
export function QueryTabSync<T extends string>({
  validTabs,
  onSelectTab,
}: {
  validTabs: readonly T[];
  onSelectTab: (tab: T) => void;
}) {
  const searchParams = useSearchParams();
  const requested = searchParams.get('tab');

  useEffect(() => {
    if (requested && (validTabs as readonly string[]).includes(requested)) {
      onSelectTab(requested as T);
    } else if (validTabs[0]) {
      onSelectTab(validTabs[0]);
    }
  }, [requested, validTabs, onSelectTab]);

  return null;
}
