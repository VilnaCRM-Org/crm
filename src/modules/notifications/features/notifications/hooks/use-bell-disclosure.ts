import { useCallback, useRef, useState } from 'react';

import useNotifications from '@vilnacrm/platform-module/hooks/use-notifications';
import type { ShellLayout } from '@vilnacrm/platform-module/ui/types';

import type { BellDisclosure } from '../types/bell-disclosure';

import useBellContextClose from './use-bell-context-close';
import useBellDismissal from './use-bell-dismissal';

export default function useBellDisclosure(layout: ShellLayout): BellDisclosure {
  const [expanded, setExpanded] = useState(false);
  const [opens, setOpens] = useState(0);
  const bell = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const { dismissAll } = useNotifications();

  const show = useCallback((): void => {
    setExpanded(true);
    setOpens((count) => count + 1);
    dismissAll();
  }, [dismissAll]);
  const close = useCallback(
    (): void => setExpanded(false),
    // Stryker disable next-line ArrayDeclaration: equivalent, deps stay Object.is-equal
    []
  );
  const toggle = useCallback((): void => (expanded ? close() : show()), [expanded, show, close]);
  const dismissal = useBellDismissal({ expanded, close, bell, wrapper });
  useBellContextClose({ layout, close });

  return { expanded, visited: opens > 0, opens, bell, wrapper, show, close, toggle, ...dismissal };
}
