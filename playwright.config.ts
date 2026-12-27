import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;

export default defineConfig({
	testDir: './e2e',
	testMatch: '**/*.spec.ts',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: 'http://127.0.0.1:4179',
		...(executablePath ? { launchOptions: { executablePath } } : {}),
		trace: 'on-first-retry',
		...devices['Desktop Chrome'],
	},
	webServer: {
		command: 'pnpm build && node e2e/seed.mjs && PORT=4179 HOST=127.0.0.1 pnpm start',
		env: {
			MONGODB_URI: process.env.E2E_MONGODB_URI ?? 'mongodb://127.0.0.1:27018',
			MONGODB_DB: process.env.E2E_MONGODB_DB ?? 'stateofsa_e2e',
			DEMO_AUTH: 'true',
		},
		url: 'http://127.0.0.1:4179',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000,
	},
});
