import { expect, test } from '@playwright/test';
test('mobile demo connects all seven tools and keeps physical and digital data separate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Better listings/ })).toBeVisible();
  await page.getByRole('link', { name: 'Try the free demo' }).click();
  const nav = page.getByRole('navigation', { name: 'Workspace tools' });
  const go = (name: string) => nav.getByRole('button', { name, exact: true }).click();
  await go('Listing audit');
  await page.getByRole('button', { name: 'Assess listing' }).click();
  const revised = page.getByRole('textbox', { name: 'Revised listing', exact: true });
  await expect(revised).toHaveValue(/Guaranteed/);
  await page
    .locator('.findings article')
    .filter({ hasText: 'Guaranteed to double productivity' })
    .getByRole('button', { name: 'Accept this improvement' })
    .click();
  await expect(revised).not.toHaveValue(/Guaranteed/);
  await expect(page.getByLabel('Original listing text')).toHaveValue(/Guaranteed/);
  await page.getByRole('button', { name: 'Send revised text to Listing studio' }).click();
  await page.getByRole('button', { name: 'Build listing draft' }).click();
  await expect(page.getByRole('textbox', { name: 'Product description', exact: true })).toHaveValue(
    /Linen cover/,
  );
  await go('Keyword studio');
  await page.getByRole('button', { name: 'Suggest keyword groups' }).click();
  await page.getByRole('checkbox', { name: 'Transfer this phrase' }).first().check();
  await page.getByRole('button', { name: 'Transfer selected phrases' }).click();
  await expect(page.getByLabel('Selected search phrases')).toHaveValue('Linen weekly planner');
  await go('Product positioning');
  await page.getByRole('button', { name: 'Prepare messaging summary' }).click();
  await page.getByRole('button', { name: 'Approve version' }).click();
  await go('Platform adapter');
  await page.getByRole('button', { name: 'Edit Shopify version' }).click();
  await expect(page.getByRole('textbox', { name: 'Search page title', exact: true })).toHaveValue(
    /Linen weekly planner/,
  );
  await page.getByRole('textbox', { name: 'Listing title', exact: true }).fill('Approved planner title');
  await page.getByRole('button', { name: 'Approve version' }).click();
  await go('Marketing studio');
  await page.getByRole('button', { name: 'Prepare campaign' }).click();
  await expect(page.getByRole('textbox', { name: 'Launch headline', exact: true })).toHaveValue(
    'Approved planner title',
  );
  await page
    .getByLabel('Current product')
    .selectOption({ label: 'Studio inventory spreadsheet · Digital' });
  await go('Publication readiness');
  await page.getByRole('button', { name: 'Prepare readiness report' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Product photography preparation', exact: true }),
  ).toHaveValue(/sample screen/);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.print-only')).toBeVisible();
  await expect(nav).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
test('purchased workspace UI edits, duplicates, exports and restores profiles', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('lb_license', 'obsolete');
    localStorage.setItem('unrelated', 'keep');
  });
  await page.route('**/api/access', (route) =>
    route.fulfill({
      json: {
        active: true,
        signedIn: true,
        workspaceId: 'user_fixture',
        remaining: 20,
        aiEnabled: false,
      },
    }),
  );
  await page.goto('/workspace');
  await page.getByRole('button', { name: 'Create a product', exact: true }).click();
  await page.getByLabel('Product name').fill('Handmade garden marker');
  await page.getByLabel('Currency code').fill('PEN');
  await page.getByRole('button', { name: 'Save product' }).click();
  await page.getByRole('button', { name: 'Edit product' }).click();
  await page.getByLabel('Brand name').fill('River Studio');
  await page.getByRole('button', { name: 'Save product' }).click();
  await page.getByRole('button', { name: 'Duplicate product' }).click();
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByRole('heading', { name: 'Handmade garden marker copy' })).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export workspace' }).click(),
  ]);
  await expect(page.getByLabel('Current product').locator('option')).toHaveCount(2);
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Delete local workspace' }).click();
  await expect(page.getByText('Local workspace deleted.')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles((await file.path())!);
  await expect(page.getByLabel('Current product').locator('option')).toHaveCount(2);
  expect(await page.evaluate(() => localStorage.getItem('lb_license'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe('keep');
  await page.goto('/demo');
  await expect(page.getByRole('heading', { name: 'Linen weekly planner' })).toBeVisible();
  await expect(page.getByText('Handmade garden marker', { exact: false })).toHaveCount(0);
});
test('anonymous access is gated and long content prints over multiple pages', async ({ page }) => {
  await page.goto('/workspace');
  await expect(page.getByRole('link', { name: 'Sign in with Whop' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Workspace tools' })).toHaveCount(0);
  await page.goto('/demo?tool=listing');
  await page.getByRole('button', { name: 'Build listing draft' }).click();
  await page
    .getByRole('textbox', { name: 'Product description', exact: true })
    .fill(
      Array.from(
        { length: 120 },
        (_, i) => `Feature description ${i + 1} · factual details for buyer review.`,
      ).join('\n\n'),
    );
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(1);
});
