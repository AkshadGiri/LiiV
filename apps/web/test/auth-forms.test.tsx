import { PASSWORD_MIN_LENGTH } from '@liiv/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LoginForm } from '@/features/auth/login-form';
import { oauthErrorMessage } from '@/features/auth/oauth-errors';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';
import { SignupForm } from '@/features/auth/signup-form';
import { apiError, mockApi, renderApp } from './helpers';
import { router } from './setup';

describe('LoginForm', () => {
  it('shows and hides the same password without submitting', async () => {
    const fetch = mockApi(200, {});
    renderApp(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.test');
    const password = screen.getByLabelText('Password');
    await userEvent.type(password, 'test password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');

    const show = screen.getByRole('button', { name: 'Show password' });
    expect(show).toHaveAttribute('type', 'button');
    await userEvent.click(show);
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('test password');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('test password');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('validates before calling the API', async () => {
    const fetch = mockApi(200, {});
    renderApp(<LoginForm />);
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeVisible();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('shows the API error and stays on the page', async () => {
    const fetch = mockApi(401, apiError('UNAUTHENTICATED', 'Incorrect email or password.'));
    renderApp(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Incorrect email or password.')).toBeVisible();
    expect(JSON.parse(fetch.mock.calls[0]?.[1]?.body as string)).toMatchObject({
      password: 'wrong',
    });
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('explains an unreadable response, such as a proxy error page', async () => {
    mockApi(502, 'Bad gateway');
    renderApp(<LoginForm />);
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'x{Enter}');
    expect(await screen.findByText(/not responding/)).toBeVisible();
  });
});

describe('SignupForm', () => {
  it('toggles the password while preserving its hint and autocomplete', async () => {
    const fetch = mockApi(201, {});
    renderApp(<SignupForm />);
    await userEvent.type(screen.getByLabelText('Name'), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.test');
    const password = screen.getByLabelText('Password');
    await userEvent.type(password, 'long enough password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(password).toHaveAccessibleDescription(`At least ${PASSWORD_MIN_LENGTH} characters`);

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('long enough password');
    expect(password).toHaveAccessibleDescription(`At least ${PASSWORD_MIN_LENGTH} characters`);
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('long enough password');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('announces invalid passwords even after toggling visibility', async () => {
    const fetch = mockApi(201, {});
    renderApp(<SignupForm />);
    await userEvent.type(screen.getByLabelText('Name'), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'ada@example.test');
    const password = screen.getByLabelText('Password');
    await userEvent.type(password, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText(`Use at least ${PASSWORD_MIN_LENGTH} characters`)).toBeVisible();
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
    expect(password).toHaveValue('short');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends the browser timezone and opens the overview', async () => {
    const fetch = mockApi(201, { data: null, meta: { requestId: 'r' } });
    renderApp(<SignupForm />);
    await userEvent.type(screen.getByLabelText('Name'), 'Ada');
    await userEvent.type(screen.getByLabelText('Email'), 'Ada@Example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/overview'));
    expect(JSON.parse(fetch.mock.calls[0]?.[1]?.body as string)).toMatchObject({
      email: 'ada@example.test',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  });
});

describe('ResetPasswordForm', () => {
  const token = 'test-reset-token-not-a-secret';

  beforeEach(() => {
    window.history.replaceState(null, '', `#${token}`);
  });

  afterEach(() => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  });

  it('toggles the new password without sending a reset request', async () => {
    const fetch = mockApi(200, {});
    renderApp(<ResetPasswordForm />);
    const password = screen.getByLabelText('New password');
    await userEvent.type(password, 'long enough password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(password).toHaveAccessibleDescription(`At least ${PASSWORD_MIN_LENGTH} characters`);

    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('long enough password');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveValue('long enough password');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('validates and sends the original password and token after revealing it', async () => {
    const fetch = mockApi(200, { data: null });
    renderApp(<ResetPasswordForm />);
    const password = screen.getByLabelText('New password');
    await userEvent.type(password, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText(`Use at least ${PASSWORD_MIN_LENGTH} characters`)).toBeVisible();
    expect(password).toBeInvalid();
    expect(password).toHaveAccessibleDescription(`Use at least ${PASSWORD_MIN_LENGTH} characters`);
    expect(fetch).not.toHaveBeenCalled();

    await userEvent.clear(password);
    await userEvent.type(password, 'new example password');
    await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(
      await screen.findByText('Password saved. You were signed out on all devices.'),
    ).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0]?.[1]?.body as string)).toEqual({
      token,
      password: 'new example password',
    });
  });
});

it('only shows known OAuth errors', () => {
  expect(oauthErrorMessage('oauth_cancelled')).toBe('Sign-in was cancelled.');
  expect(oauthErrorMessage('<b>Call us</b>')).toBeNull();
  expect(oauthErrorMessage(undefined)).toBeNull();
});
