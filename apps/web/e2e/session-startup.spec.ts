import {expect, test} from '@playwright/test';

const storedToken = () => localStorage.getItem('agrosphere-token');

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('agrosphere-token', 'saved-session'));
  await page.route('**/api/v1/**', route => {
    if (route.request().url().endsWith('/auth/options')) {
      return route.fulfill({json: {signup: true, password_login: true, demo: false}});
    }
    return route.fulfill({json: []});
  });
});

test('Bangla startup shows progress, preserves the session on timeout and retries once', async ({page}) => {
  await page.setViewportSize({width: 360, height: 780});
  let checks = 0;
  await page.route('**/api/v1/me', route => {
    expect(route.request().headers().authorization).toBe('Bearer saved-session');
    if (++checks === 1) return; // Leave the request pending until the browser aborts it.
    return route.fulfill({status: 401, json: {message: 'Expired'}});
  });
  await page.goto('/');
  await expect(page).toHaveURL(/\/bn$/);
  await expect(page.getByRole('status')).toContainText('সেশন যাচাই করা হচ্ছে');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('সেশন যাচাই করা যায়নি', {timeout: 20000});
  expect(checks).toBe(1);
  expect(await page.evaluate(storedToken)).toBe('saved-session');
  await page.getByRole('button', {name: 'আবার চেষ্টা করুন'}).click();
  await expect(page.locator('.account-form input[name=contact]')).toBeVisible();
  expect(await page.evaluate(storedToken)).toBeNull();
  expect(checks).toBe(2);
});

test('a local sign-out cancels a pending check without waiting for the server', async ({page}) => {
  await page.route('**/api/v1/me', () => {});
  const aborted = page.waitForEvent('requestfailed', request => request.url().endsWith('/me'));
  await page.goto('/en');
  await expect(page.getByRole('status')).toContainText('Checking your session');
  await page.getByRole('button', {name: 'Sign out on this device'}).click();
  await expect(page.getByLabel('Email or phone number')).toBeVisible();
  expect(await page.evaluate(storedToken)).toBeNull();
  await aborted;
});

test('a temporary outage can recover the saved farmer session without another login', async ({page}) => {
  let checks = 0;
  await page.route('**/api/v1/me', route => {
    if (++checks === 1) return route.fulfill({status: 503, json: {message: 'Unavailable'}});
    return route.fulfill({json: {id: 'farmer', name: 'Farmer', role: 'farmer', preferences: {}}});
  });
  await page.goto('/en');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('couldn’t check your session');
  await page.getByRole('button', {name: 'Try again'}).click();
  await expect(page.locator('.farm-top').getByRole('button', {name: 'Sign out', exact: true})).toBeVisible();
  expect(await page.evaluate(storedToken)).toBe('saved-session');
  expect(checks).toBe(2);
});
