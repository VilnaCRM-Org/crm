import { type Dispatch, useRef } from 'react';

import useCurrentUserOverrideStore from '../stores/use-current-user-override-store';
import type {
  AdoptedUser,
  ProfileLoadAction,
  UserEntityAdoption,
} from '../types/hooks/use-profile-load';

export default function useUserAdoption(dispatch: Dispatch<ProfileLoadAction>): UserEntityAdoption {
  const adopted = useRef<AdoptedUser>({ email: null, revision: 0 });
  const publish = useCurrentUserOverrideStore((store) => store.publish);

  return {
    adopt: (user): void => {
      adopted.current = { email: user.email, revision: adopted.current.revision + 1 };
      dispatch({ type: 'adopt', user });
      publish({ userId: user.id, fullName: user.fullName, avatarUrl: user.avatarUrl });
    },
    confirm: (email: string, confirmed: boolean): void =>
      dispatch({ type: 'confirm', email, confirmed }),
    isCurrent: (email: string): boolean =>
      adopted.current.email === null || adopted.current.email === email,
    revision: (): number => adopted.current.revision,
  };
}
