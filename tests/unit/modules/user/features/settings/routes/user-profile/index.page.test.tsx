import '@testing-library/jest-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse } from 'msw';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router';

import UserProfile from '@/modules/user/features/settings/routes/user-profile';
import twoFactorStatusStore from '@/modules/user/lib/two-factor/two-factor-status-store';
import type { TwoFactorStatus } from '@/modules/user/types/two-factor/two-factor-status';
import '@tests/utils/shell-container';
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
import seedSessionToken from '@tests/utils/seed-session-token';
import useConnectivityStore from '@vilnacrm/platform-module/connectivity';
import sessionStore from '@vilnacrm/platform-module/session';

jest.mock('@/modules/user/features/settings/hooks/use-social-links', () =>
  jest.requireActual('@tests/unit/utils/social-links-stub')
);

const NAME = 'Ваше ПІБ';
const EMAIL = 'E-mail';
const CODE = 'Код із застосунку';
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
const UNCONFIRMED = /^Сервер не відповів, тому ми не знаємо, чи зміни збережено\./;

const NEW_EMAIL = buildEmail();
const NEW_NAME = buildFullName();
const NEW_PASSWORD = buildPassword();
const ENTERED_PASSWORD = buildPassword();
const KEPT_PASSWORD = buildPassword();
const TOTP = '123456';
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

interface MountOptions {
  readonly signOut?: () => void;
  readonly twoFactorStatus?: TwoFactorStatus;
  readonly node?: typeof loaded;
}

const mount = async ({
  signOut = jest.fn(),
  twoFactorStatus = 'disabled',
  node = loaded,
}: MountOptions = {}): Promise<void> => {
  twoFactorStatusStore.record(twoFactorStatus);
  answerProfileOperation('CurrentUser', {
    respond: () => HttpResponse.json({ data: { meUser: node } }),
  });
  render(
    <I18nextProvider i18n={createSettingsLocaleI18n('uk', ['en'])}>
      <OutcomeNoticeHeader />
      <main>
        <MemoryRouter>
          <SessionOutlet signOut={signOut}>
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
  save = SAVE_NAME
): Promise<ReturnType<typeof answerProfileOperation>> => {
  const answered = answerProfileOperation('UpdateUser', { respond: answer });
  await userEvent.click(saveButton(save));
  return answered;
};

const submitEmailWith = (
  answer: () => Response
): Promise<ReturnType<typeof answerProfileOperation>> => submitWith(answer, SAVE_EMAIL);

const submitPasswordWith = async (
  answer: () => Response
): Promise<ReturnType<typeof answerProfileOperation>> => {
  await typeInto(NEW, NEW_PASSWORD);
  await typeInto(CURRENT, ENTERED_PASSWORD);
  return submitWith(answer, SAVE_PASSWORD);
};

const NOTICE_TEXT =
  /Зміни збережено|Ми надіслали|Ви успішно|Не вдалося зберегти|Забагато|Сервер не відповів/;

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
    seedSessionToken(buildToken());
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
    const answered = answerProfileOperation('UpdateUser', {
      respond: () => saved({ initials: NEW_NAME }),
    });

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
    expect(screen.queryByRole('button', { name: SAVE_NAME })).not.toBeInTheDocument();
    expect(answered[0]?.variables['input']).toStrictEqual({
      id: loaded.id,
      initials: NEW_NAME,
      clientMutationId: expect.any(String),
    });
  });

  it('saves an e-mail with no password and shows the pending address', async () => {
    await mount();
    await editEmail();

    const answered = await submitEmailWith(() => saved({ pendingEmail: NEW_EMAIL }));

    expect(await screen.findByText(EMAIL_SENT)).toBeVisible();
    expect(field(EMAIL)).toHaveValue(loaded.email);
    expect(screen.getByText(new RegExp(`Очікує підтвердження: ${NEW_EMAIL}`))).toHaveAttribute(
      'id',
      'email-pending'
    );
    await waitFor(() => expect(field(EMAIL)).toHaveFocus());
    expect(answered[0]?.variables['input']).toStrictEqual({
      id: loaded.id,
      email: NEW_EMAIL,
      clientMutationId: expect.any(String),
    });
  });

  it('shows the pending address of a change made before the page loaded', async () => {
    await mount({ node: { ...loaded, pendingEmail: NEW_EMAIL } });

    expect(screen.getByText(new RegExp(`Очікує підтвердження: ${NEW_EMAIL}`))).toBeVisible();
    expect(field(EMAIL)).toHaveValue(loaded.email);
  });

  it('sends the app code with an e-mail change when 2FA is on', async () => {
    await mount({ twoFactorStatus: 'enabled', node: { ...loaded, twoFactorEnabled: true } });
    await editEmail();
    await typeInto(CODE, TOTP);

    const answered = await submitEmailWith(() => saved({ pendingEmail: NEW_EMAIL }));

    expect(await screen.findByText(EMAIL_SENT)).toBeVisible();
    expect(answered[0]?.variables['input']).toStrictEqual({
      id: loaded.id,
      email: NEW_EMAIL,
      twoFactorCode: TOTP,
      clientMutationId: expect.any(String),
    });
  });

  it.each([
    [
      'FORBIDDEN "Two-factor code required."',
      { message: 'Two-factor code required.', extensions: { code: 'FORBIDDEN', status: 403 } },
      'Введіть код із застосунку автентифікації',
    ],
    [
      'TWO_FACTOR_CODE_INVALID',
      {
        message: 'Invalid two-factor code.',
        extensions: { code: 'TWO_FACTOR_CODE_INVALID', status: 401 },
      },
      'Невірний код. Спробуйте ще раз.',
    ],
  ])('shows %s on the code field and keeps the session', async (_name, error, message) => {
    await mount();
    await editEmail();
    const token = sessionStore.token();

    await submitEmailWith(() => graphQLError(error));

    expect(await screen.findByText(message)).toBeVisible();
    await waitFor(() => expect(field(CODE)).toHaveFocus());
    expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
    expect(field(EMAIL)).toHaveValue(NEW_EMAIL);
    expect(sessionStore.token()).toBe(token);
    expect(screen.queryByText(GENERIC)).not.toBeInTheDocument();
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
    await submitEmailWith(() => saved({ initials: NEW_NAME, pendingEmail: NEW_EMAIL }));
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
  ])('shows the wrong-password error on the current password for %s', async (_name, message) => {
    await mount();

    await submitPasswordWith(() => graphQLError(invalidPassword(message)));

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

  it('shows the re-authentication notice with a sign-in action and keeps the entry', async () => {
    const signOut = jest.fn();
    await mount({ signOut });
    await editEmail(TAKEN_EMAIL);
    const token = sessionStore.token();

    await submitEmailWith(() =>
      graphQLError({
        message: 'Re-authentication required.',
        extensions: { code: 'REAUTHENTICATION_REQUIRED', status: 403 },
      })
    );

    expect(
      await screen.findByText(
        'З міркувань безпеки ця зміна потребує входу протягом останніх 5 хвилин. ' +
          'Увійдіть ще раз, а потім збережіть зміну.'
      )
    ).toBeVisible();
    expect(screen.queryByText(GENERIC)).not.toBeInTheDocument();
    expect(field(EMAIL)).toHaveValue(TAKEN_EMAIL);
    expect(sessionStore.token()).toBe(token);
    expect(signOut).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Увійти знову' }));

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('shows the generic notice for "Access Denied." and keeps the session', async () => {
    await mount();
    await editName();
    const token = sessionStore.token();

    await submitWith(() =>
      graphQLError({ message: 'Access Denied.', extensions: { code: 'FORBIDDEN', status: 403 } })
    );

    expect(await screen.findByText(GENERIC)).toBeVisible();
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toHaveFocus());
    expect(field(NAME)).toHaveValue(NEW_NAME);
    expect(sessionStore.token()).toBe(token);
  });

  it('shows the rate-limit notice without an action for an HTTP 429', async () => {
    await mount();
    await editName();

    await submitWith(() => new HttpResponse(null, { status: 429 }));

    expect(await screen.findByText('Забагато спроб. Спробуйте пізніше.')).toBeVisible();
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
  });

  it('offers a retry for a 503 that submits once more and ends on the input', async () => {
    await mount();
    await editName();
    let sent = 0;
    const answered = answerProfileOperation('UpdateUser', {
      respond: () => {
        sent += 1;
        return sent === 1 ? new HttpResponse(null, { status: 503 }) : saved({ initials: NEW_NAME });
      },
    });
    await userEvent.click(saveButton());
    expect(await screen.findByText(TRANSIENT)).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: RETRY }));

    await waitFor(() => expect(answered).toHaveLength(2));
    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringContaining(SAVED)]));
    expect(screen.queryByText(TRANSIENT)).not.toBeInTheDocument();
    await waitFor(() => expect(field(NAME)).toHaveFocus());
  });

  it('calls an unanswered save unconfirmed, with no retry, when the re-read lacks it', async () => {
    await mount();
    await editName();

    const answered = await submitWith(() => HttpResponse.error());

    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringMatching(UNCONFIRMED)]));
    expect(answered).toHaveLength(1);
    expect(screen.queryByRole('button', { name: RETRY })).not.toBeInTheDocument();
    expect(field(NAME)).toHaveValue(NEW_NAME);
  });

  it('reports a save with no answer saved when the re-read shows it', async () => {
    await mount();
    await editName();
    answerProfileOperation('CurrentUser', {
      respond: () => HttpResponse.json({ data: { meUser: { ...loaded, initials: NEW_NAME } } }),
    });

    await submitWith(() => HttpResponse.error());

    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringContaining(SAVED)]));
  });

  const failNameThenSaveEmail = async (): Promise<ReturnType<typeof answerProfileOperation>> => {
    await editName();
    await editEmail();
    const replies = [
      (): Response => new HttpResponse(null, { status: 503 }),
      (): Response => saved({ pendingEmail: NEW_EMAIL }),
      (): Response => saved({ initials: NEW_NAME, pendingEmail: NEW_EMAIL }),
    ];
    const answered = await submitWith(() => (replies.shift() ?? saved)());
    await waitFor(() => expect(noticeTexts()).toEqual([expect.stringContaining(TRANSIENT)]));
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

    await waitFor(() => expect(sessionStore.token()).toBeNull());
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

  describe('a first password', () => {
    const social = { ...loaded, hasPassword: false };
    const SET_PASSWORD = 'Встановити пароль';

    it('sets it through setPasswordUser and then offers the change-password section', async () => {
      await mount({ node: social });
      expect(screen.queryByLabelText(CURRENT)).not.toBeInTheDocument();
      const answered = answerProfileOperation('SetPasswordUser', {
        respond: () =>
          HttpResponse.json({
            data: { setPasswordUser: { user: { ...social, hasPassword: true } } },
          }),
      });
      await typeInto(NEW, NEW_PASSWORD);

      await userEvent.click(saveButton(SET_PASSWORD));

      expect(await screen.findByText('Ви встановили пароль')).toBeVisible();
      expect(await screen.findByLabelText(CURRENT)).toHaveValue('');
      expect(saveButton(SAVE_PASSWORD)).toBeInTheDocument();
      expect(answered[0]?.variables['input']).toStrictEqual({
        id: loaded.id,
        newPassword: NEW_PASSWORD,
        clientMutationId: expect.any(String),
      });
    });

    it('switches to the change-password section when the account already has one', async () => {
      await mount({ node: social });
      answerProfileOperation('SetPasswordUser', {
        respond: () =>
          graphQLError({
            message: 'Password is already set',
            extensions: { code: 'PASSWORD_ALREADY_SET', status: 409 },
          }),
      });
      await typeInto(NEW, NEW_PASSWORD);

      await userEvent.click(saveButton(SET_PASSWORD));

      expect(
        await screen.findByText(
          'Ваш обліковий запис уже має пароль. Введіть поточний, щоб змінити його.'
        )
      ).toBeVisible();
      expect(await screen.findByLabelText(CURRENT)).toBeInTheDocument();
    });

    it('asks for the app code the server requires and sends it on the next save', async () => {
      const REQUIRED = 'Введіть код із застосунку автентифікації';
      await mount({ node: social, twoFactorStatus: 'unknown' });
      const answered = answerProfileOperation('SetPasswordUser', {
        respond: () =>
          answered.length === 1
            ? graphQLError({
                message: 'Two-factor code required.',
                extensions: { code: 'FORBIDDEN', status: 403 },
              })
            : HttpResponse.json({
                data: { setPasswordUser: { user: { ...social, hasPassword: true } } },
              }),
      });
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
      await typeInto(NEW, NEW_PASSWORD);

      await userEvent.click(saveButton(SET_PASSWORD));

      expect(await screen.findByText(REQUIRED)).toBeVisible();
      await waitFor(() => expect(field(CODE)).toHaveFocus());
      expect(field(CODE)).toHaveAttribute('aria-invalid', 'true');
      expect(field(CODE)).toHaveAccessibleDescription(expect.stringContaining(REQUIRED));
      await typeInto(CODE, TOTP);
      await userEvent.click(saveButton(SET_PASSWORD));

      expect(await screen.findByText('Ви встановили пароль')).toBeVisible();
      expect(screen.queryByText(REQUIRED)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(CODE)).not.toBeInTheDocument();
      expect(answered[1]?.variables['input']).toStrictEqual({
        id: loaded.id,
        newPassword: NEW_PASSWORD,
        twoFactorCode: TOTP,
        clientMutationId: expect.any(String),
      });
    });
  });
});
