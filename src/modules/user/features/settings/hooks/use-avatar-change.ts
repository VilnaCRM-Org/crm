import { useState } from 'react';

import type { AvatarChange, AvatarChangeOptions } from '../types/hooks/use-avatar-change';
import AvatarFileValidator from '../utils/avatar-file-validator';

import useAvatarSettle from './use-avatar-settle';
import useAvatarSubmit from './use-avatar-submit';

export default function useAvatarChange(options: AvatarChangeOptions): AvatarChange {
  const [validator] = useState(() => new AvatarFileValidator());
  const settle = useAvatarSettle(options);
  const { busy, send } = useAvatarSubmit(settle);
  const userId = options.user.id;

  return {
    busy,
    accept: validator.accept,
    upload: (file: File): void => {
      const problem = validator.problemOf(file);
      if (problem === null) send({ kind: 'upload', userId, file });
      else settle({ kind: 'failed', reason: problem }, 'upload');
    },
    remove: (): void => send({ kind: 'remove', userId }),
  };
}
