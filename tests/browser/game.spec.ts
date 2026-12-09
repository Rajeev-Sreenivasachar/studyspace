import { expect, test, type Page } from '@playwright/test';
import { utcDay } from '../../src/lib/model';
import { catalog } from '../../src/server/catalog';
import { selection } from '../../src/server/input';
import { buildGame } from '../../src/server/questions';

async function loadDaily(page: Page) {
  await page.goto('/play/daily');
  await page.getByRole('button', { name: /load today’s game/i }).click();
  await page.getByRole('button', { name: /start question 1/i }).click();
  await expect(page.getByRole('heading', { name: /^name /i })).toBeVisible();
}

test('daily expires automatically, tracks a full ten-round game and prevents a second try', async ({ page }) => {
  await loadDaily(page);
  await expect(page.getByLabel(/seconds remaining/i)).toHaveText(/^(20|19)s$/);
  await expect(page.getByText('Time’s up', { exact: true })).toBeVisible({ timeout: 25_000 });
  for (let index = 1; index < 10; index++) {
    await page.getByRole('button', { name: 'Next question' }).click();
    await expect(page.getByLabel('Your answer')).toBeVisible();
    await page.getByRole('button', { name: 'Pass', exact: true }).click();
  }
  await expect(page.getByRole('heading', { name: /that’s a wrap/i })).toBeVisible();
  await expect(page.locator('.result-strip span')).toHaveCount(10);
  await page.getByRole('link', { name: 'See your stats' }).click();
  await expect(page.getByRole('heading', { name: /my stats/i })).toBeVisible();
  await expect(page.getByText('Longest daily streak')).toBeVisible();
  await expect(page.getByText('1 day', { exact: true })).toBeVisible();
  await page.goto('/play/daily');
  await page.getByRole('button', { name: /load today’s game/i }).click();
  await expect(page.getByRole('heading', { name: /that’s a wrap/i })).toBeVisible();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete data', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm deletion' }).click();
  await expect(page.getByText('Game data deleted.')).toBeVisible();
  await page.goto('/stats');
  await expect(page.getByText('Nothing in rotation yet.')).toBeVisible();
});

test('desktop home and mobile game fit the viewport and return no navigation errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /how deep is your rotation/i })).toBeVisible();
  await page.screenshot({ path: 'test-results/songillion-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('heading', { name: /how deep is your rotation/i })).toBeVisible();
  await page.screenshot({ path: 'test-results/songillion-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('link', { name: 'Play the daily' }).click();
  await page.getByRole('button', { name: /load today’s game/i }).click();
  await page.getByRole('button', { name: /start question 1/i }).click();
  await expect(page.getByLabel('Your answer')).toBeVisible();
  await page.screenshot({ path: 'test-results/songillion-round-mobile.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(errors).toEqual([]);
});

test('unlimited, genre and artist modes start and recover the active round', async ({ page }) => {
  await page.goto('/play/unlimited');
  await page.getByLabel('Difficulty').selectOption('hard');
  await page.getByRole('button', { name: /load questions/i }).click();
  await page.getByRole('button', { name: /start question 1/i }).click();
  await page.getByLabel('Your answer').fill('zzzz invented answer');
  await page.getByRole('button', { name: /lock answer/i }).click();
  await expect(page.getByText('No points', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Report answer' }).click();
  await page.getByLabel('What answer should count?').fill('Test answer report from Playwright.');
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByText(/^(Report saved|Note saved on this device)\.$/)).toBeVisible();

  await page.goto('/play/genre');
  await page.getByRole('button', { name: 'Hip-hop', exact: true }).click();
  await page.getByRole('button', { name: /load questions/i }).click();
  await page.getByRole('button', { name: /start question 1/i }).click();
  await expect(page.getByLabel('Your answer')).toBeVisible();
  const prompt = await page.locator('h1').innerText();
  await page.reload();
  await expect(page.getByRole('heading', { name: prompt })).toBeVisible();

  await page.goto('/play/artist');
  await page.getByRole('combobox', { name: 'Artist' }).fill('Frank Ocean');
  await page.getByRole('button', { name: /Frank Ocean/ }).first().click({ timeout: 15_000 });
  await page.getByRole('button', { name: /load questions/i }).click();
  await page.getByRole('button', { name: /start question 1/i }).click();
  await expect(page.getByLabel('Your answer')).toBeVisible();
});

test('a verified answer selected from autocomplete reveals its locked score', async ({ page }) => {
  const [first] = buildGame(catalog, selection({ mode: 'daily' }), 'daily:' + utcDay());
  const titleCount = new Map<string, number>();
  for (const answer of first.answers) titleCount.set(answer.title, (titleCount.get(answer.title) ?? 0) + 1);
  const answer = first.answers.find(answer => answer.title.length > 3 && titleCount.get(answer.title) === 1)!;
  await loadDaily(page);
  await page.getByLabel('Your answer').fill(answer.title);
  await page.getByRole('listbox').getByText(answer.title, { exact: true }).first().click();
  await page.getByRole('button', { name: 'Lock answer' }).click();
  await expect(page.getByRole('meter')).toHaveAttribute('aria-valuenow', String(first.scores[answer.id].points));
  await expect(page.getByRole('button', { name: 'Next question' })).toBeVisible();
});

test('info pages, art metadata and feedback work', async ({ page, request }) => {
  for (const route of ['/about', '/how-to-play', '/privacy', '/settings', '/stats', '/feedback', '/opengraph-image', '/icon.svg']) {
    expect((await request.get(route)).status(), route).toBe(200);
  }
  await page.goto('/feedback');
  await page.getByLabel('Your feedback').fill('QA test message from a local browser.');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByText(/^(Feedback saved\. Thanks for sending it|Note saved on this device)\.$/)).toBeVisible();
});
