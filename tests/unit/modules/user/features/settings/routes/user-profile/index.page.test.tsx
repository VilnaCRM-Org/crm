import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import useConnectivityStore from '@/lib/connectivity/use-connectivity-store';
import UserProfile from '@/modules/user/features/settings/routes/user-profile';
import useAuthStore, { CLEARED_AUTH_STATE } from '@auth/stores/use-auth-store';
import {
  buildEmail,
  buildFullName,
  buildPassword,
  buildToken,
  buildUserIri,
  buildUserNode,
} from '@tests/builders';
import { answerProfileOperation } from '@tests/integration/mocks/profile-operations';
import server from '@tests/integration/mocks/server';
import createSettingsLocaleI18n from '@tests/unit/utils/create-settings-locale-i18n';
import OutcomeNoticeHeader from '@tests/unit/utils/outcome-notice-header';
import SessionOutlet from '@tests/unit/utils/session-outlet';
import { resetClientStores } from '@tests/utils/reset-client-stores';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

const NAME = 'Ваше ПІБ';
const EMAIL = 'E-mail';
const NAME_PASSWORD = 'Пароль для зміни імені';
const EMAIL_PASSWORD = 'Пароль для зміни пошти';
const CURRENT = 'Поточний пароль';
const NEW = 'Новий пароль';
const SAVE_NAME = 'Зберегти ім’я';
const SAVE_EMAIL = 'Зберегти пошту';
const SAVE_PASSWORD = 'Зберегти зміни';
const SAVED = 'Зміни збережено';
const EMAIL_SENT = 'Ми надіслали посилання для підтвердження на нову адресу';
const PASSWORD_CHANGED = 'Ви успішно змінили пароль';
const GENERIC = 'Не вдалося зберегти зміни. Спробуйте пізніше.';
const TRANSIENT = 'Не вдалося зберегти зміни. Перевірте з’єднання та спробуйте ще раз.';
const RETRY = 'Спробувати ще раз';

const NEW_EMAIL = buildEmail();
const NEW_NAME = buildFullName();
const NEW_PASSWORD = buildPassword();
const ENTERED_PASSWORD = buildPassword();
const KEPT_PASSWORD = buildPassword();
const TAKEN_EMAIL = buildEmail();

const loaded = buildUserNode({
  id: buildUserIri(),
  initials: buildFullName(),
  email: buildEmail(),
  confirmed: true,
});

const TAKEN_CODE = 'EMAIL_ALREADY_REGISTERED';

const validationError = (violations: readonly Record<string, string>[]): object => ({
  message: violations.map(({ path, message }) => `${path}: ${message}`).join('\n'),
  extensions: { code: 'VALIDATION_FAILED', status: 422, violations },
});

const invalidPassword = (message: string): object => ({
  message,
  extensions: { code: 'INVALID_PASSWORD', status: 400 },
});

const graphQLError = (error: object): Response =>
  HttpResponse.json({ data: null, errors: [error] });

const saved = (overrides = {}): Response =>
  HttpResponse.json({ data: { updateUser: { user: { ...loaded, ...overrides } } } });

const mount = async (): Promise<void> => {
  answerProfileOperation('CurrentUser', {
    respond: () => HttpResponse.json({ data: { users: { edges: [{ node: loaded }] } } }),
  });
  render(
    <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
      <OutcomeNoticeHeader />
      <main>
        <MemoryRouter>
          <SessionOutlet>
            <UserProfile />
          </SessionOutlet>
        </MemoryRouter>
      </main>
    </I18nextProvider>
  );
  await screen.findByRole('heading', { level: 2, name: 'Особисті дані' });
};

const field = (label: string): HTMLInputElement => screen.getByLabelText(label) as HTMLInputElement;

const saveButton = (name = SAVE_NAME): HTMLElement => screen.getByRole('button', { name });

const typeInto = async (label: string, text: string): Promise<void> => {
  await userEvent.type(field(label), text);
};

const editName = async (): Promise<void> => {
  await userEvent.clear(field(NAME));
  await typeInto(NAME, NEW_NAME);
};

const editEmail = async (email = NEW_EMAIL): Promise<void> => {
  await userEvent.clear(field(EMAIL));
  await typeInto(EMAIL, email);
};

const submitWith = async (
  answer: () => Response,
  password = NAME_PASSWORD,
  save = SAVE_NAME
): Promise<ReturnType<typeof answerProfileOperation>> => {
  const answered = answerProfileOperation('UpdateUser', { respond: answer });
  await typeInto(password, ENTERED_PASSWORD);
  await userEvent.click(saveButton(save));
  return answered;
};

const submitEmailWith = (
  answer: () => Response
): Promise<ReturnType<typeof answerProfileOperation>> =>
  submitWith(answer, EMAIL_PASSWORD, SAVE_EMAIL);

const submitPasswordWith = async (
  answer: () => Response
): Promise<ReturnType<typeof answerProfileOperation>> => {
  await typeInto(NEW, NEW_PASSWORD);
  return submitWith(answer, CURRENT, SAVE_PASSWORD);
};

const NOTICE_TEXT = /Зміни збережено|Ми надіслали|Ви успішно|Не вдалося зберегти|Забагато/;

const noticeTexts = (): string[] =>
  screen
    .queryAllByText(NOTICE_TEXT)
    .filter((node) => node.getAttribute('role') === null)
    .map((node) => node.textContent ?? '');

describe('settings page save outcomes (page)', () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'error' });
  });

  beforeEach(() => {
    resetClientStores();
    useAuthStore.setState({ ...CLEARED_AUTH_STATE, token: buildToken() });
    useConnectivityStore.setState({ online: true });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
    useAuthStore.setState(CLEARED_AUTH_STATE);
    useConnectivityStore.setState({ online: true });
  });

  it('saves a name: one notice row announced once, focus on the input, payload shown', async () => {
    await mount();
    await editName();
    answerProfileOperation('UpdateUser', { respond: () => saved({ initials: NEW_NAME }) });
    await typeInto(NAME_PASSWORD, ENTERED_PASSWORD);

    await userEvent.click(saveButton());

    await screen.findByRole('button', { name: 'Закрити сповіщення' });
    expect(noticeTexts()).toEqual([expect.stringContaining(SAVED)]);
    const regions = screen
      .getAllByRole('status')
      .filter((node) => node.textContent?.includes(SAVED));
    expect(regions).toHaveLength(1);
    await waitFor(() => expect(field(NAME)).toHaveFocus());
    expect(screen.getByText(NEW_NAME)).toBeVisible();
    expect(field(NAME)).toHaveValue(NEW_NAME);
    expect(screen.queryByLabelText(NAME_PASSWORD)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: SAVE_NAME })).not.toBeInTheDocument();
  });

  it('saves an e-mail and shows the confirmation-link notice', async () => {
    await mount();
    await editEmail();

    await submitEmailWith(() => saved({ email: NEW_EMAIL, confirmed: false }));

    expect(await screen.findByText(EMAIL_SENT)).toBeVisible();
    expect(field(EMAIL)).toHaveValue(NEW_EMAIL);
    await waitFor(() => expect(field(EMAIL)).toHaveFocus());
  });

  it('saves a password, empties the form and keeps focus on its Save', async () => {
    await mount();

    await submitPasswordWith(() => saved());

    expect(await screen.findByText(PASSWORD_CHANGED)).toBeVisible();
    await waitFor(() => expect(saveButton(SAVE_PASSWORD)).toHaveFocus());
    expect(field(CURRENT)).toHaveValue('');
    expect(field(NEW)).toHaveValue('');
  });

  it('sends one request when Save is activated twice before the answer', async () => {
    await mount();
    await editName();
    let release = (): void => undefined;
    const answered = answerProfileOperation('UpdateUser', {
      until: new Promise<void>((resolve) => {
        release = resolve;
      }),
      respond: () => saved({ initials: NEW_NAME }),
    });
    await typeInto(NAME_PASSWORD, ENTERED_PASSWORD);

    await userEvent.click(saveButton());
    fireEvent.click(saveButton());
    await waitFor(() => expect(answered).toHaveLength(1));
    release();

    await waitFor(() => expect(noticeTexts()).toHaveLength(1));
    expect(answered).toHaveLength(1);
  });

  it('lists one notice row per save in order and keeps the drafts of the other forms', async () => {
    await mount();
    await editEmail();
    await typeInto(NEW, NEW_PASSWORD);
    await typeInto(CURRENT, KEPT_PASSWORD);
    await editName();

    const name = await submitWith(() => saved({ initials: NEW_NAME }));
    await waitFor(() => expect(noticeTexts()).toHaveLength(1));
    expect(field(EMAIL)).toHaveValue(NEW_EMAIL);
    expect(field(NEW)).toHaveValue(NEW_PASSWORD);
    expect(field(CURRENT)).toHaveValue(KEPT_PASSWORD);
    await submitEmailWith(() => saved({ initials: NEW_NAME, email: NEW_EMAIL }));
    await waitFor(() => expect(noticeTexts()).toHaveLength(2));
    await userEvent.click(saveButton(SAVE_PASSWORD));

    await waitFor(() => expect(noticeTexts()).toHaveLength(3));
    expect(noticeTexts().map((text) => text.replace(/\s+/g, ' '))).toEqual([
      expect.stringContaining(SAVED),
      expect.stringContaining(EMAIL_SENT),
      expect.stringContaining(PASSWORD_CHANGED),
    ]);
    expect(name).toHaveLength(1);
  });

  it.each([
    [
      'a violation coded EMAIL_ALREADY_REGISTERED',
      validationError([
        { path: 'email', message: 'Ця email-адреса вже зареєстрована', code: TAKEN_CODE },
      ]),
    ],
    [
      'a top-level EMAIL_ALREADY_REGISTERED 409',
      {
        message: 'Ця email-адреса вже зареєстрована',
        extensions: { code: TAKEN_CODE, status: 409 },
      },
    ],
  ])('shows the e-mail taken error on the e-mail field for %s', async (_name, error) => {
    await mount();
    await editEmail(TAKEN_EMAIL);

    await submitEmailWith(() => graphQLError(error));

    expect(await screen.findByText('Електронна адреса вже використовується')).toBeVisible();
    await waitFor(() => expect(field(EMAIL)).toHaveFocus());
    expect(field(EMAIL)).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows the name error on the name and focuses it', async () => {
    await mount();
    await editName();

    await submitWith(() =>
      graphQLError(validationError([{ path: 'initials', message: 'Bad name' }]))
    );

    expect(
      await screen.findByText('Будь ласка, введіть повне ім’я у правильному форматі')
    ).toBeVisible();
    await waitFor(() => expect(field(NAME)).toHaveFocus());
  });

  it('shows the new-password error on the new password and focuses it', async () => {
    await mount();

    await submitPasswordWith(() =>
      graphQLError(validationError([{ path: 'newPassword', message: 'Too weak' }]))
    );

    expect(
      await screen.findByText('Пароль не відповідає вимогам. Перевірте правила нижче')
    ).toBeVisible();
    await waitFor(() => expect(field(NEW)).toHaveFocus());
  });

  it('shows the generic notice and no field error for a list with an unknown path', async () => {
    await mount();
    await editName();

    await submitWith(() =>
      graphQLError(
        validationError([
          { path: 'initials', message: 'Bad name' },
          { path: 'clientMutationId', message: 'Bad' },
        ])
      )
    );

    expect(await screen.findByText(GENERIC)).toBeVisible();
    expect(field(NAME)).not.toHaveAttribute('aria-invalid', 'true');
  });

  it.each([
    ['an English message', 'Old password is invalid'],
    ['a Ukrainian message', 'Старий пароль невірний'],
  ])('shows the wrong-password error on the name password for %s', async (_name, message) => {
    await mount();
    await editName();

    await submitWith(() => graphQLError(invalidPassword(message)));

    expect(await screen.findByText('Неправильний поточний пароль')).toBeVisible();
    await waitFor(() => expect(field(NAME_PASSWORD)).toHaveFocus());
    expect(field(NAME)).toHaveValue(NEW_NAME);
  });

  it('shows the wrong-password error on the current password of the password form', async () => {
    await mount();

    await submitPasswordWith(() => graphQLError(invalidPassword('Old password is invalid')));

    expect(await screen.findByText('Неправильний поточний пароль')).toBeVisible();
    await waitFor(() => expect(field(CURRENT)).toHaveFocus());
    expect(field(NEW)).toHaveValue(NEW_PASSWORD);
  });

  it('shows the generic notice for an unknown message that carries FORBIDDEN', async () => {
    await mount();
    await editName();

    await submitWith(() =>
      graphQLError({ message: 'Something odd', extensions: { code: 'FORBIDDEN' } })
    );

    expect(await screen.findByText(GENERIC)).toBeVisible();
  });

  it.each([
    [
      'REAUTHENTICATION_REQUIRED',
      {
        message: 'Re-authentication required.',
        extensions: { code: 'REAUTHENTICATION_REQUIRED', status: 403 },
      },
      'З міркувань безпеки увійдіть ще раз, а потім збережіть зміну.',
    ],
    [
      'FORBIDDEN "Two-factor code required."',
      { message: 'Two-factor code required.', extensions: { code: 'FORBIDDEN', status: 403 } },
      /^Двофакторну автентифікацію увімкнено, .* поки що неможливо\.$/,
    ],
  ])(
    'shows its own notice for %s and keeps the session and the entry',
    async (_name, error, notice) => {
      await mount();
      await editEmail(TAKEN_EMAIL);
      const { token } = useAuthStore.getState();

      await submitEmailWith(() => graphQLError(error));

      expect(await screen.findByText(notice)).toBeVisible();
      expect(screen.queryByText(GENERIC)).not.toBeInTheDocument();
      expect(field(EMAIL)).toHaveValue(TAKEN_EMAIL);
      expect(useAuthStore.getState().token).toBe(token);
    }
  );

  it('shows the generic notice for "Access Denied." and keeps the session', async () => {
    await mount();
    await editName();
    const { token } = useAuthStore.getState();

    await submitWith(() =>
      graphQLError({ message: 'Access Denied.', extensions: { code: 'FORBIDDEN', status: 403 } })
    );

    expect(await screen.findByText(GENERIC)).toBeVisible();
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toHaveFocus());
    expect(field(NAME)).toHaveValue(NEW_NAME);
    expect(useAuthStore.getState().token).toBe(token);
  });

  it('shows the rate-limit notice without an action for an HTTP 429', async () => {
    await mount();
    await editName();

    await submitWith(() => new HttpResponse(null, { status: 429 }));

    expect(await screen.findByText('Забагато спроб. Спробуйте пізніше.')).toBeVisible();
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
  });

  it.each([
    ['a 503', (): Response => new HttpResponse(null, { status: 503 })],
    ['no answer', (): Response => HttpResponse.error()],
  ])('offers a retry for %s that submits once more and ends on the input', async (_n, fail) => {
    await mount();
    await editName();
    let sent = 0;
    const answered = answerProfileOperation('UpdateUser', {
      respond: () => {
        sent += 1;
        return sent === 1 ? fail() : saved({ initials: NEW_NAME });
      },
    });
    await typeInto(NAME_PASSWORD, ENTERED_PASSWORD);
    await userEvent.click(saveButton());
    expect(await screen.findByText(TRANSIENT)).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: RETRY }));

    await waitFor(() => expect(answered).toHaveLength(2));
    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringContaining(SAVED)]));
    expect(screen.queryByText(TRANSIENT)).not.toBeInTheDocument();
    await waitFor(() => expect(field(NAME)).toHaveFocus());
  });

  const failNameThenSaveEmail = async (): Promise<ReturnType<typeof answerProfileOperation>> => {
    await editName();
    await editEmail();
    const replies = [
      (): Response => new HttpResponse(null, { status: 503 }),
      (): Response => saved({ email: NEW_EMAIL, confirmed: false }),
      (): Response => saved({ initials: NEW_NAME, email: NEW_EMAIL, confirmed: false }),
    ];
    const answered = await submitWith(() => (replies.shift() ?? saved)());
    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringContaining(TRANSIENT)]));
    await typeInto(EMAIL_PASSWORD, ENTERED_PASSWORD);
    await userEvent.click(saveButton(SAVE_EMAIL));
    await waitFor(() => expect(noticeTexts()).toHaveLength(2));
    expect(noticeTexts()[1]).toContain(EMAIL_SENT);
    return answered;
  };

  it('retries the name save, not the e-mail saved after it', async () => {
    await mount();
    const answered = await failNameThenSaveEmail();

    await userEvent.click(screen.getByRole('button', { name: RETRY }));

    await waitFor(() => expect(answered).toHaveLength(3));
    const retried = answered[2]?.variables['input'] as Record<string, unknown>;
    expect(retried).toMatchObject({ initials: NEW_NAME });
    expect(retried).not.toHaveProperty('email');
    expect(answered[1]?.variables['input']).toHaveProperty('email', NEW_EMAIL);
    await waitFor(() => expect(noticeTexts().join(' ')).not.toContain(TRANSIENT));
  });

  it('returns focus to the target of the latest save when the last notice row closes', async () => {
    await mount();
    await failNameThenSaveEmail();
    const [nameClose, emailClose] = screen.getAllByRole('button', { name: 'Закрити сповіщення' });

    await userEvent.click(emailClose as HTMLElement);
    expect(nameClose).toHaveFocus();
    await userEvent.click(nameClose as HTMLElement);

    expect(noticeTexts()).toHaveLength(0);
    expect(field(EMAIL)).toHaveFocus();
    expect(saveButton()).not.toHaveFocus();
  });

  it('sends nothing when the retry is activated while offline', async () => {
    await mount();
    await editName();
    const answered = await submitWith(() => new HttpResponse(null, { status: 503 }));
    await screen.findByText(TRANSIENT);
    act(() => useConnectivityStore.setState({ online: false }));

    await userEvent.click(await screen.findByRole('button', { name: RETRY }));

    expect(saveButton()).toBeDisabled();
    expect(answered).toHaveLength(1);
  });

  it('shows nothing for an ended session and keeps the form quiet', async () => {
    await mount();
    await editName();

    await submitWith(
      () =>
        new HttpResponse(JSON.stringify({ title: 'Unauthorized', status: 401 }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        })
    );

    await waitFor(() => expect(useAuthStore.getState().token).toBeNull());
    expect(screen.queryByRole('button', { name: 'Закрити сповіщення' })).not.toBeInTheDocument();
    expect(screen.queryByText(GENERIC)).not.toBeInTheDocument();
    expect(screen.queryAllByRole('alert').filter((node) => node.textContent !== '')).toEqual([]);
  });

  it('clears a server field error when its field is edited next', async () => {
    await mount();
    await editEmail(TAKEN_EMAIL);
    await submitEmailWith(() =>
      graphQLError(
        validationError([
          { path: 'email', message: 'This email address is already registered', code: TAKEN_CODE },
        ])
      )
    );
    await screen.findByText('Електронна адреса вже використовується');

    await userEvent.type(field(EMAIL), 'x');

    await waitFor(() =>
      expect(screen.queryByText('Електронна адреса вже використовується')).not.toBeInTheDocument()
    );
  });

  it('keeps the notice through Clear and returns focus to the password Save on close', async () => {
    await mount();
    await submitPasswordWith(() => saved());
    await screen.findByRole('button', { name: 'Закрити сповіщення' });

    await userEvent.click(screen.getByRole('button', { name: 'Очистити' }));
    expect(noticeTexts()).toHaveLength(1);
    expect(field(NAME)).toHaveValue(loaded.initials);

    await userEvent.click(screen.getByRole('button', { name: 'Закрити сповіщення' }));

    expect(noticeTexts()).toHaveLength(0);
    expect(saveButton(SAVE_PASSWORD)).toHaveFocus();
  });

  it('returns focus to the name input on the last close, because its Save hid', async () => {
    await mount();
    await editName();
    await submitWith(() => saved({ initials: NEW_NAME }));
    await screen.findByRole('button', { name: 'Закрити сповіщення' });

    await userEvent.click(screen.getByRole('button', { name: 'Закрити сповіщення' }));

    expect(noticeTexts()).toHaveLength(0);
    expect(field(NAME)).toHaveFocus();
  });
});
