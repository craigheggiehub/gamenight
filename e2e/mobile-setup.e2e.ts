import { expect, test } from '@playwright/test';

test('phone setup opens a game dialog with the Start Game menu visible and starts the game', async ({ page }) => {
  await page.goto('/');

  // A visible storage warning is expected when the server runs with ephemeral memory storage.
  await expect(page.getByText(/Demo storage:/)).toBeVisible();

  await page.getByRole('link', { name: /Start a Game Night/i }).click();
  await expect(page).toHaveURL(/\/setup$/);

  await page.getByRole('button', { name: /Create Session/i }).click();
  await expect(page.getByRole('heading', { name: /Create your teams/i })).toBeVisible();
  await expect(page.getByText('Host recovery code')).toBeVisible();

  await page.getByRole('button', { name: /Add 4 sample teams/i }).click();
  await expect(page.getByText('Team Legends')).toBeVisible();
  await page.getByRole('button', { name: /Next: Players/i }).click();

  await page.getByRole('button', { name: /Skip for now/i }).click();
  await page.getByRole('button', { name: /Continue without a TV/i }).click();
  await expect(page.getByRole('heading', { name: /Pick your first game/i })).toBeVisible();

  const firstPlayable = page.getByRole('button', { name: /Set up & play/i }).first();
  await expect(firstPlayable).toBeVisible();
  await firstPlayable.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  // Let the slide-up animation finish before measuring the final position.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined));
  const startButton = dialog.getByRole('button', { name: /Start Game/i });
  await expect(startButton).toBeVisible();

  // On a 390x844 phone the dialog and its Start Game footer must sit inside the screen without page scrolling.
  const dialogBox = await dialog.boundingBox();
  const startBox = await startButton.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(startBox).not.toBeNull();
  expect(dialogBox!.y).toBeGreaterThanOrEqual(0);
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(844);
  expect(startBox!.y).toBeGreaterThanOrEqual(0);
  expect(startBox!.y + startBox!.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');

  await startButton.click();
  await expect(page).toHaveURL(/\/host$/);
});
