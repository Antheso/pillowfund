import { expect, test } from './test';

test('opens under the production CSP with nothing blocked', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Start with an account' })).toBeVisible();
});

test('notices a CSP violation', async ({ page, problems }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Start with an account' })).toBeVisible();
  await page.evaluate(() => {
    const image = new Image();
    image.src = 'https://example.invalid/pixel.png';
    document.body.append(image);
  });
  await expect.poll(() => problems.join('\n')).toContain('Content Security Policy');
  // Seen; clear it so the check after this test passes.
  problems.splice(0);
});
