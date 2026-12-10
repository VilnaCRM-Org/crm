import type { Decorator } from '@storybook/react-webpack5';
import { type JSX, useLayoutEffect } from 'react';

import { STORY_USER } from './profile-provider-decorators';

function currentUserAnswer(fullName: string): Response {
  const node = { ...STORY_USER, initials: fullName };

  return new Response(JSON.stringify({ data: { meUser: node } }), {
    headers: { 'content-type': 'application/json' },
  });
}

export function withCurrentUserAnswer(fullName: string = STORY_USER.fullName): Decorator {
  return function CurrentUserAnswerDecorator(Story): JSX.Element {
    useLayoutEffect(() => {
      const realFetch = globalThis.fetch;
      globalThis.fetch = async (): Promise<Response> => currentUserAnswer(fullName);

      return (): void => {
        globalThis.fetch = realFetch;
      };
    }, []);
    return <Story />;
  };
}

export function withCurrentUserFailure(): Decorator {
  return function CurrentUserFailureDecorator(Story): JSX.Element {
    useLayoutEffect(() => {
      const realFetch = globalThis.fetch;
      globalThis.fetch = async (): Promise<Response> => new Response(null, { status: 503 });

      return (): void => {
        globalThis.fetch = realFetch;
      };
    }, []);
    return <Story />;
  };
}
