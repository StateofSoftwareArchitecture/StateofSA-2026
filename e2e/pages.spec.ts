import { expect, test, type Page } from '@playwright/test';

const publicPages = ['/', '/about', '/contact', '/login'] as const;
const protectedPages = ['/survey', '/profile', '/profile/results/e2e-fixture', '/admin', '/admin/team'] as const;

async function expectLoaded(page: Page, route: string): Promise<void> {
	const response = await page.goto(route, { waitUntil: 'networkidle' });
	expect(response, route).not.toBeNull();
	expect(response?.status(), route).toBe(200);
	expect(await page.locator('body').textContent(), route).toBeTruthy();
}

test.describe('page navigation', () => {
	test('renders every public page without browser errors', async ({ page }) => {
		const browserErrors: string[] = [];
		page.on('pageerror', (error) => browserErrors.push(error.message));
		page.on('console', (message) => {
			if (message.type() === 'error') browserErrors.push(message.text());
		});

		for (const route of publicPages) await expectLoaded(page, route);
		expect(browserErrors).toEqual([]);
	});

	test('redirects every protected page to login when unauthenticated', async ({ page }) => {
		for (const route of protectedPages) {
			await expectLoaded(page, route);
			expect(new URL(page.url()).pathname, route).toBe('/login');
		}
	});

	test('loads participant pages after demo authentication', async ({ page }) => {
		await page.goto('/auth/demo/participant?redirectTo=/profile', { waitUntil: 'networkidle' });
		expect(new URL(page.url()).pathname).toBe('/profile');
		for (const route of ['/profile', '/survey', '/profile/results/e2e-fixture']) await expectLoaded(page, route);
	});

	test('localizes the shell before the survey starts and keeps active survey content in English', async ({ page }) => {
		await page.goto('/about', { waitUntil: 'networkidle' });
		await page.context().addCookies([{ name: 'stateofsa-locale', value: 'pt-BR', url: new URL(page.url()).origin }]);

		await page.goto('/auth/demo/participant?redirectTo=/survey', { waitUntil: 'networkidle' });
		await expect(page.getByRole('button', { name: /Iniciar pesquisa/ })).toBeVisible();
		await page.getByRole('button', { name: /Iniciar pesquisa/ }).click();

		await expect(page.getByRole('button', { name: /Review answers/ })).toBeVisible();
		await expect(page.locator('[placeholder="Type your response"]').first()).toBeVisible();

		await page.goto('/about', { waitUntil: 'networkidle' });
		await expect(page.getByText('em contexto.')).toBeVisible();
		await page.goto('/contact', { waitUntil: 'networkidle' });
		await expect(page.getByText('visão mais clara.')).toBeVisible();
	});

	test('loads admin pages after staff demo authentication', async ({ page }) => {
		await page.goto('/auth/demo/staff?redirectTo=/admin', { waitUntil: 'networkidle' });
		expect(new URL(page.url()).pathname).toBe('/admin');
		for (const route of ['/admin', '/admin/team']) await expectLoaded(page, route);
	});

	test('serves the not-found page for an unknown route', async ({ page }) => {
		const response = await page.goto('/e2e-route-that-does-not-exist', { waitUntil: 'networkidle' });
		expect(response).not.toBeNull();
		expect(response?.status()).toBe(404);
		expect(await page.locator('body').textContent()).toBeTruthy();
	});
});
