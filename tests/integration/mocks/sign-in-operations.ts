import { http } from 'msw';

import server, { SIGN_OUT_URL, userServiceGraphql } from './server';

export interface AnsweredSignIn {
  readonly variables: Readonly<Record<string, unknown>>;
  readonly authorization: string | null;
}

export const answerSignIn = (respond: () => Response): AnsweredSignIn[] => {
  const answered: AnsweredSignIn[] = [];
  server.use(
    userServiceGraphql.mutation('SignInUser', ({ variables, request }) => {
      answered.push({ variables, authorization: request.headers.get('authorization') });
      return respond();
    })
  );
  return answered;
};

export const answerChallenge = (respond: () => Response): AnsweredSignIn[] => {
  const answered: AnsweredSignIn[] = [];
  server.use(
    userServiceGraphql.mutation('CompleteTwoFactorUser', ({ variables, request }) => {
      answered.push({ variables, authorization: request.headers.get('authorization') });
      return respond();
    })
  );
  return answered;
};

export const answerRefresh = (respond: () => Response): AnsweredSignIn[] => {
  const answered: AnsweredSignIn[] = [];
  server.use(
    userServiceGraphql.mutation('RefreshTokenUser', ({ variables, request }) => {
      answered.push({ variables, authorization: request.headers.get('authorization') });
      return respond();
    })
  );
  return answered;
};

export interface AnsweredSignOut {
  readonly authorization: string | null;
  readonly credentials: RequestCredentials;
  readonly body: string;
}

export const answerSignOut = (respond: () => Response): AnsweredSignOut[] => {
  const answered: AnsweredSignOut[] = [];
  server.use(
    http.post(SIGN_OUT_URL, async ({ request }) => {
      answered.push({
        authorization: request.headers.get('authorization'),
        credentials: request.credentials,
        body: await request.text(),
      });
      return respond();
    })
  );
  return answered;
};
