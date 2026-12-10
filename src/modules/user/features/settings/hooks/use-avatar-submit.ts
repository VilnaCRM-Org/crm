import { useState } from 'react';

import AUTH_TOKENS from '@/modules/user/config/tokens';
import useAbortableSubmit from '@/modules/user/hooks/use-abortable-submit';
import { useService } from '@vilnacrm/platform-module/di';

import type AvatarProvider from '../data-providers/avatar-provider';
import type { AvatarChangeRequest, AvatarIntent } from '../types/avatar';
import type { AvatarSettle, AvatarSubmit } from '../types/hooks/use-avatar-change';

export default function useAvatarSubmit(settle: AvatarSettle): AvatarSubmit {
  const provider = useService<AvatarProvider>(AUTH_TOKENS.AvatarProvider);
  const [intent, setIntent] = useState<AvatarIntent>('upload');
  const { isSubmitting, submit } = useAbortableSubmit(
    (request: AvatarChangeRequest, signal: AbortSignal) => provider.change(request, signal)
  );

  const send = (request: AvatarChangeRequest): void => {
    if (isSubmitting) return;
    setIntent(request.kind);
    void submit(request).then((outcome) => {
      if (outcome !== null) settle(outcome, request.kind);
    });
  };

  return { busy: isSubmitting ? intent : null, send };
}
