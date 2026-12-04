import { useLayoutEffect } from 'react';

import type { FollowedEvent } from '@/components/types/ui-bell-notice';

function runTwoFramesLater(run: () => void): () => void {
  let frame = window.requestAnimationFrame(() => {
    frame = window.requestAnimationFrame(run);
  });

  return (): void => window.cancelAnimationFrame(frame);
}

function follow(type: FollowedEvent, run: () => void): () => void {
  let cancel: (() => void) | null = null;
  const schedule = (): void => {
    cancel?.();
    cancel = runTwoFramesLater(run);
  };
  window.addEventListener(type, schedule);

  return (): void => {
    window.removeEventListener(type, schedule);
    cancel?.();
  };
}

export default function useFrameFollow(type: FollowedEvent, run: () => void): void {
  useLayoutEffect(() => follow(type, run), [type, run]);
}
