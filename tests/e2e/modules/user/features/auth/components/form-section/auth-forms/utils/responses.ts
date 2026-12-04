import { Route } from '@playwright/test';

import fulfillCreateUserSuccess from '@tests/e2e/utils/create-user-response';

import { userData } from '../constants/constants';

const ALREADY_REGISTERED = 'This email address is already registered';

export async function successResponse(route: Route): Promise<void> {
  await fulfillCreateUserSuccess(userData)(route);
}

export const serverErrorResponse =
  (status: number, body: Record<string, unknown>) =>
  async (route: Route): Promise<void> => {
    await route.fulfill({
      status,
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
    });
  };

export async function emailTakenResponse(route: Route): Promise<void> {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      data: { createUser: null },
      errors: [
        {
          message: `email: ${ALREADY_REGISTERED}`,
          extensions: {
            code: 'VALIDATION_FAILED',
            status: 422,
            violations: [
              { path: 'email', message: ALREADY_REGISTERED, code: 'EMAIL_ALREADY_REGISTERED' },
            ],
          },
        },
      ],
    }),
  });
}
